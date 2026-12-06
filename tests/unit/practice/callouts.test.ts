import { describe, expect, it } from "vitest";
import { MAPS, getMap } from "@/content/maps";
import { EMPTY_PROGRESS, applyAnswer, buildQuestion, buildQuiz, normalize, scorePct, searchCallouts, zonesOverlap } from "@/tools/practice/callouts.logic";
import { mulberry32, shuffle } from "@/tools/practice/rng";

describe("searchCallouts", () => {
  it("finds a callout that exists on several maps", () => {
    const hits = searchCallouts(MAPS, "heaven");
    const maps = new Set(hits.filter((h) => h.callout.name === "Heaven").map((h) => h.map.slug));
    expect(maps.has("nuke")).toBe(true);
    expect(maps.has("cache")).toBe(true);
    expect(maps.size).toBeGreaterThanOrEqual(4);
  });

  it("ranks exact name matches before partial ones", () => {
    const hits = searchCallouts(MAPS, "mid");
    expect(hits[0].callout.name).toBe("Mid");
    const firstPartial = hits.findIndex((h) => h.callout.name !== "Mid");
    expect(hits.slice(0, firstPartial).every((h) => h.rank === 0)).toBe(true);
    expect(hits.some((h) => h.callout.name === "Top Mid")).toBe(true);
  });

  it("matches aliases, ignoring case, punctuation and apostrophes", () => {
    const hits = searchCallouts(MAPS, "SNIPERS nest", "mirage");
    expect(hits[0].callout.name).toBe("Window");
    expect(hits[0].matched).toBe("alias");
    expect(normalize("Sniper’s  Nest!")).toBe("snipers nest");
  });

  it("filters by map and returns everything for an empty query", () => {
    const mirage = getMap("mirage")!;
    expect(searchCallouts(MAPS, "", "mirage")).toHaveLength(mirage.callouts.length);
    expect(searchCallouts(MAPS, "banana", "mirage")).toHaveLength(0);
    expect(searchCallouts(MAPS, "banana")[0].map.slug).toBe("inferno");
  });

  it("returns nothing for nonsense", () => {
    expect(searchCallouts(MAPS, "zzzqqq")).toHaveLength(0);
  });
});

describe("quiz generation", () => {
  it("always includes the answer exactly once and never duplicates options", () => {
    for (const m of MAPS) {
      for (let seed = 1; seed <= 25; seed++) {
        const rng = mulberry32(seed);
        for (const c of m.callouts) {
          const q = buildQuestion(m, c.id, rng);
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options).size).toBe(4);
          expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
          expect(q.answer).toBe(c.name);
        }
      }
    }
  });

  it("does not ask the same zone twice and caps at the callout count", () => {
    const m = getMap("nuke")!;
    const quiz = buildQuiz(m, 10, mulberry32(7));
    expect(quiz).toHaveLength(10);
    expect(new Set(quiz.map((q) => q.targetId)).size).toBe(10);
    expect(buildQuiz(m, 999, mulberry32(7))).toHaveLength(m.callouts.length);
  });

  it("is deterministic for a seed and throws on an unknown id", () => {
    const m = getMap("mirage")!;
    expect(buildQuiz(m, 5, mulberry32(3))).toEqual(buildQuiz(m, 5, mulberry32(3)));
    expect(() => buildQuestion(m, "nope", mulberry32(1))).toThrow();
  });

  it("tracks score and streak", () => {
    let p = EMPTY_PROGRESS;
    for (const ok of [true, true, false, true, true, true]) p = applyAnswer(p, ok);
    expect(p).toEqual({ asked: 6, correct: 5, streak: 3, bestStreak: 3 });
    expect(scorePct(p)).toBe(83);
    expect(scorePct(EMPTY_PROGRESS)).toBe(0);
  });
});

describe("helpers", () => {
  it("shuffle keeps the same members", () => {
    const src = [1, 2, 3, 4, 5, 6];
    const out = shuffle(src, mulberry32(42));
    expect(out.slice().sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("zonesOverlap treats touching edges as separate", () => {
    expect(zonesOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
    expect(zonesOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 10, h: 10 })).toBe(true);
  });
});
