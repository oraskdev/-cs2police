import { describe, expect, it } from "vitest";
import { HISTORY_LIMIT, accuracyPct, addSession, axisTicks, hitIndex, hitPoints, mergeHistory, movingAverage, parseHistory, personalBests, serializeHistory, sessionStats, spawnTarget, type AimSession, type Target } from "@/tools/practice/aim.logic";
import { mulberry32 } from "@/tools/practice/rng";

const s = (over: Partial<AimSession>): AimSession => ({ id: "a", at: "2026-12-01T10:00:00.000Z", mode: "gridshot", duration: 30, size: "medium", input: "pointer", hits: 40, misses: 10, accuracy: 80, avgTimeToHit: 520, score: 5000, ...over });

describe("scoring", () => {
  it("awards 100 points plus a linear speed bonus", () => {
    expect(hitPoints(0)).toBe(200);
    expect(hitPoints(400)).toBe(160);
    expect(hitPoints(1000)).toBe(100);
    expect(hitPoints(2500)).toBe(100);
    expect(hitPoints(-5)).toBe(200);
  });

  it("computes accuracy to one decimal", () => {
    expect(accuracyPct(0, 0)).toBe(0);
    expect(accuracyPct(45, 5)).toBe(90);
    expect(accuracyPct(2, 1)).toBe(66.7);
  });

  it("summarises a session: 3 hits at 400/500/600 ms and 2 misses", () => {
    expect(sessionStats([400, 500, 600], 2)).toEqual({ hits: 3, misses: 2, accuracy: 60, avgTimeToHit: 500, score: 160 + 150 + 140 - 100 });
  });

  it("never returns a negative score and handles zero hits", () => {
    expect(sessionStats([], 9)).toEqual({ hits: 0, misses: 9, accuracy: 0, avgTimeToHit: null, score: 0 });
  });
});

describe("targets", () => {
  it("spawns inside the arena and away from existing targets", () => {
    const rng = mulberry32(11);
    const arena = { w: 320, h: 240 };
    const targets: Target[] = [];
    for (let i = 0; i < 3; i++) targets.push(spawnTarget(arena, 24, targets, rng, i, 0));
    for (const t of targets) {
      expect(t.x - t.r).toBeGreaterThanOrEqual(0);
      expect(t.y - t.r).toBeGreaterThanOrEqual(0);
      expect(t.x + t.r).toBeLessThanOrEqual(arena.w);
      expect(t.y + t.r).toBeLessThanOrEqual(arena.h);
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      expect(Math.hypot(targets[i].x - targets[j].x, targets[i].y - targets[j].y)).toBeGreaterThanOrEqual(48);
    }
  });

  it("stays in bounds over many spawns", () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 500; i++) {
      const t = spawnTarget({ w: 280, h: 200 }, 34, [], rng, i, 0);
      expect(t.x).toBeGreaterThanOrEqual(34);
      expect(t.x).toBeLessThanOrEqual(280 - 34);
      expect(t.y).toBeGreaterThanOrEqual(34);
      expect(t.y).toBeLessThanOrEqual(200 - 34);
    }
  });

  it("hit-tests circles", () => {
    const t: Target[] = [{ id: 1, x: 100, y: 100, r: 20, bornAt: 0 }];
    expect(hitIndex(t, 110, 110)).toBe(0);
    expect(hitIndex(t, 120, 100)).toBe(0);
    expect(hitIndex(t, 121, 100)).toBe(-1);
    expect(hitIndex(t, 125, 100, 6)).toBe(0);
    expect(hitIndex([], 1, 1)).toBe(-1);
  });
});

describe("history", () => {
  it("round-trips through serialise and parse", () => {
    const list = [s({ id: "a" }), s({ id: "b", at: "2026-12-02T10:00:00.000Z", mode: "flick" })];
    expect(parseHistory(serializeHistory(list))).toEqual(list);
  });

  it("drops invalid entries and bad JSON", () => {
    expect(parseHistory("not json")).toEqual([]);
    expect(parseHistory(null)).toEqual([]);
    const raw = JSON.stringify({ v: 1, sessions: [s({ id: "ok" }), { id: "bad" }, s({ id: "x", mode: "aimbot" as never }), s({ id: "y", accuracy: 140 }), s({ id: "z", hits: -1 }), "str", null] });
    expect(parseHistory(raw).map((x) => x.id)).toEqual(["ok"]);
  });

  it("strips unknown fields, sorts by time, de-duplicates and caps the length", () => {
    const withExtra = { ...s({ id: "e" }), evil: "<script>" };
    expect(Object.keys(parseHistory(JSON.stringify([withExtra]))[0])).not.toContain("evil");
    const merged = mergeHistory([s({ id: "late", at: "2026-12-05T00:00:00.000Z" })], [s({ id: "early", at: "2026-11-01T00:00:00.000Z" }), s({ id: "late", at: "2026-12-05T00:00:00.000Z" })]);
    expect(merged.map((x) => x.id)).toEqual(["early", "late"]);
    const many = Array.from({ length: HISTORY_LIMIT + 20 }, (_, i) => s({ id: `s${i}`, at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }));
    const capped = parseHistory(JSON.stringify(many));
    expect(capped).toHaveLength(HISTORY_LIMIT);
    expect(capped[capped.length - 1].id).toBe(`s${HISTORY_LIMIT + 19}`);
  });

  it("adds a session, replacing one with the same id", () => {
    const out = addSession([s({ id: "a", score: 1 })], s({ id: "a", score: 2 }));
    expect(out).toHaveLength(1);
    expect(out[0].score).toBe(2);
  });
});

describe("progress maths", () => {
  it("computes a trailing 7-session moving average", () => {
    expect(movingAverage([10, 20, 30], 7)).toEqual([10, 15, 20]);
    const vals = [70, 72, 74, 76, 78, 80, 82, 84];
    const ma = movingAverage(vals, 7);
    expect(ma[6]).toBe(76);
    expect(ma[7]).toBe(78);
  });

  it("skips nulls and handles small windows", () => {
    expect(movingAverage([null, 100, null, 200], 2)).toEqual([null, 100, 100, 200]);
    expect(movingAverage([1, 2, 3], 1)).toEqual([1, 2, 3]);
    expect(movingAverage([], 7)).toEqual([]);
  });

  it("finds personal bests per mode", () => {
    const pb = personalBests([
      s({ id: "1", mode: "gridshot", score: 4000, accuracy: 80, avgTimeToHit: 500 }),
      s({ id: "2", mode: "gridshot", score: 6000, accuracy: 75, avgTimeToHit: 430 }),
      s({ id: "3", mode: "flick", score: 3000, accuracy: 90, avgTimeToHit: null, hits: 0 }),
    ]);
    expect(pb).toEqual([
      { mode: "gridshot", sessions: 2, bestScore: 6000, bestAccuracy: 80, fastestAvg: 430 },
      { mode: "flick", sessions: 1, bestScore: 3000, bestAccuracy: 90, fastestAvg: null },
    ]);
    expect(personalBests([])).toEqual([]);
  });

  it("builds tidy axis ticks that cover the range", () => {
    const t = axisTicks(62, 91);
    expect(t[0]).toBeLessThanOrEqual(62);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(91);
    expect(axisTicks(5, 5).length).toBeGreaterThanOrEqual(2);
    expect(axisTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  });
});
