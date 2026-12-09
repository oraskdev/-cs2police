import { describe, expect, it } from "vitest";
import { CALLOUT_QUESTIONS, completedSetDays, dailySet, dayProgress, hashSeed, isDay, meetsChallenge } from "@/lib/training/daily";
import { ACTIVE_DUTY_MAPS } from "@/content/maps";
import type { Rec } from "@/lib/training/stats";

describe("daily challenge seed", () => {
  it("is deterministic per UTC date", () => {
    expect(dailySet("2026-12-09")).toEqual(dailySet("2026-12-09"));
    expect(hashSeed("cs2p-daily:2026-12-09")).toBe(hashSeed("cs2p-daily:2026-12-09"));
    expect(hashSeed("a")).not.toBe(hashSeed("b"));
  });
  it("varies across days and always uses valid settings", () => {
    const sets = Array.from({ length: 60 }, (_, i) => dailySet(new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)));
    const maps = new Set(sets.map((s) => s[2].params.map));
    expect(maps.size).toBeGreaterThan(2);
    for (const s of sets) {
      expect(s.map((c) => c.id)).toEqual(["reaction", "aim", "callouts", "recoil"]);
      expect(ACTIVE_DUTY_MAPS.map((m) => m.slug)).toContain(s[2].params.map);
      expect(s[2].href).toContain(`n=${CALLOUT_QUESTIONS}`);
    }
  });
  it("rejects malformed days", () => {
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-12-09")).toBe(true);
    expect(() => dailySet("yesterday")).toThrow();
  });
});

describe("daily challenge completion", () => {
  const day = "2026-12-09";
  const set = dailySet(day);
  const [rc, ac, cc, pc] = set;
  const at = `${day}T10:00:00.000Z`;
  const full: Rec[] = [
    { kind: "reaction", score: 250, at, detail: { times: [250, 250, 250, 250, 250] } },
    { kind: "aim", score: 2000, at, detail: { mode: ac.params.mode, duration: 30, accuracy: 90 } },
    { kind: "callouts", score: 9, at, detail: { map: cc.params.map, asked: 10, bestStreak: 9 } },
    { kind: "recoil", score: 70, at, detail: { pattern: pc.params.pattern, difficulty: "hard", devs: Array(({ rifle: 30, smg: 25, climb: 20 } as Record<string, number>)[pc.params.pattern!]).fill(5) } },
  ];
  it("needs matching settings, not just the right kind", () => {
    expect(meetsChallenge(cc, { ...full[2], detail: { map: "not-the-day", asked: 10 } }, "easy")).toBe(false);
    expect(meetsChallenge(ac, { ...full[1], detail: { mode: ac.params.mode, duration: 60, accuracy: 100 } }, "easy")).toBe(false);
    expect(meetsChallenge(rc, full[0], "hard")).toBe(true);
    expect(meetsChallenge(rc, { ...full[0], score: 300 }, "hard")).toBe(false);
  });
  it("counts only results from that UTC day and respects difficulty", () => {
    expect(dayProgress(day, full, "hard").complete).toBe(true);
    expect(dayProgress("2026-12-10", full, "easy").count).toBe(0);
    const normalRecoil = full.map((r) => (r.kind === "recoil" ? { ...r, detail: { ...(r.detail as object), difficulty: "normal" } } : r));
    expect(dayProgress(day, normalRecoil, "hard").done.recoil).toBe(false);
    expect(dayProgress(day, normalRecoil, "normal").complete).toBe(true);
    expect(completedSetDays(full, "easy")).toEqual([day]);
    expect(completedSetDays(full.slice(0, 3), "easy")).toEqual([]);
  });
});
