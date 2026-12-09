import { describe, expect, it } from "vitest";
import { DIFFICULTIES, PATTERNS, PATTERN_IDS, applyDelta, bulletPoints, deviation, intervalMs, recoilAt, recoilOffsets, scoreSpray } from "@/tools/training/recoil.logic";

describe("illustrative recoil patterns", () => {
  it("start at zero, climb upward and have the declared bullet count", () => {
    for (const p of PATTERN_IDS) {
      const o = recoilOffsets(p, "normal");
      expect(o).toHaveLength(PATTERNS[p].bullets);
      expect(o[0]).toEqual({ x: 0, y: 0 });
      expect(o[o.length - 1].y).toBeLessThan(-100);
    }
  });
  it("scale with difficulty, and hard-mode kicks are deterministic per seed", () => {
    expect(recoilOffsets("climb", "easy")[10].y).toBeCloseTo(recoilOffsets("climb", "normal")[10].y * DIFFICULTIES.easy.scale, 0);
    expect(recoilOffsets("rifle", "hard", 7)).toEqual(recoilOffsets("rifle", "hard", 7));
    expect(recoilOffsets("rifle", "hard", 7)).not.toEqual(recoilOffsets("rifle", "hard", 8));
    expect(recoilOffsets("rifle", "normal", 7)).toEqual(recoilOffsets("rifle", "normal", 8));
    expect(intervalMs("rifle", "easy")).toBe(140);
  });
  it("interpolates between bullets", () => {
    const o = [{ x: 0, y: 0 }, { x: 10, y: -20 }];
    expect(recoilAt(o, 100, 50)).toEqual({ x: 5, y: -10 });
    expect(recoilAt(o, 100, 500)).toEqual({ x: 10, y: -20 });
  });
});

describe("spray scoring", () => {
  it("measures deviation as recoil plus compensation", () => {
    expect(deviation({ x: 0, y: -30 }, { x: 0, y: 30 })).toBe(0);
    expect(deviation({ x: 3, y: -30 }, { x: 0, y: 26 })).toBe(5);
  });
  it("gives full points inside the circle and zero at four radii", () => {
    expect(bulletPoints(16, 16)).toBe(1);
    expect(bulletPoints(32, 16)).toBeCloseTo(2 / 3);
    expect(bulletPoints(64, 16)).toBe(0);
    expect(bulletPoints(-1, 16)).toBe(0);
  });
  it("counts unfired bullets as zero so a short spray never beats a full one", () => {
    const full = scoreSpray(Array(20).fill(20), "climb", "normal");
    const short = scoreSpray(Array(10).fill(0), "climb", "normal");
    expect(full.score).toBeGreaterThan(short.score);
    expect(short).toMatchObject({ score: 50, fired: 10, bullets: 20, hits: 10 });
  });
  it("converts mouse deltas to drill units by the drill's on-screen width", () => {
    expect(applyDelta({ x: 0, y: 0 }, 10, 20, 1, 600)).toEqual({ x: 10, y: 20 });
    expect(applyDelta({ x: 0, y: 0 }, 10, 20, 1, 300)).toEqual({ x: 20, y: 40 });
  });
});
