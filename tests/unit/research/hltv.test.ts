import { describe, expect, it } from "vitest";
import { R1, R2, estimate, rating1, rating2Approx } from "@/tools/research/hltv.logic";

describe("HLTV Rating 1.0 (published formula)", () => {
  it("uses the published constants", () => {
    expect(R1).toEqual({ avgKpr: 0.679, avgSpr: 0.317, avgRmk: 1.277, survivalWeight: 0.7, divisor: 2.7 });
  });

  it("worked example: 24 rounds, 22 kills, 15 deaths, 8/4/2 multi-kill rounds", () => {
    const r = rating1({ rounds: 24, kills: 22, deaths: 15, k1: 8, k2: 4, k3: 2, k4: 0, k5: 0 });
    expect(r.kpr).toBeCloseTo(22 / 24, 12);
    expect(r.killRating).toBeCloseTo(0.916667 / 0.679, 5); // 1.35003
    expect(r.survivalRating).toBeCloseTo(0.375 / 0.317, 10); // 1.18297
    expect(r.rmk).toBeCloseTo(42 / 24, 12); // (8 + 4·4 + 9·2) / 24 = 1.75
    expect(r.multiKillRating).toBeCloseTo(1.75 / 1.277, 10); // 1.37040
    expect(r.rating).toBeCloseTo((1.350025 + 0.7 * 1.182965 + 1.370399) / 2.7, 4);
    expect(Math.round(r.rating * 100) / 100).toBe(1.31);
  });

  it("an exactly average player rates 1.00", () => {
    // 1000 rounds at the average KPR (0.679), SPR (0.317) and RMK (1.277):
    // 180 + 2·200 + 3·33 = 679 kills and 180 + 4·200 + 9·33 = 1277.
    const r = rating1({ rounds: 1000, kills: 679, deaths: 683, k1: 180, k2: 200, k3: 33 });
    expect(r.killRating).toBeCloseTo(1, 12);
    expect(r.survivalRating).toBeCloseTo(1, 12);
    expect(r.multiKillRating).toBeCloseTo(1, 12);
    expect(r.rating).toBeCloseTo(1, 12);
  });

  it("a zero-kill, all-deaths game is 0", () => {
    expect(rating1({ rounds: 20, kills: 0, deaths: 20, k1: 0, k2: 0, k3: 0, k4: 0, k5: 0 }).rating).toBe(0);
  });

  it("an ace counts 25 times a single kill in the multi-kill term", () => {
    const ace = rating1({ rounds: 10, kills: 5, deaths: 5, k5: 1 });
    const singles = rating1({ rounds: 10, kills: 5, deaths: 5, k1: 5 });
    expect(ace.rmk).toBeCloseTo(2.5, 12);
    expect(singles.rmk).toBeCloseTo(0.5, 12);
    expect(ace.rating - singles.rating).toBeCloseTo((2.0 / 1.277) / 2.7, 12);
  });
});

describe("2.0-style community approximation", () => {
  it("uses the cited regression coefficients", () => {
    expect(R2).toMatchObject({ kast: 0.0073, kpr: 0.3591, dpr: -0.5329, impact: 0.2372, adr: 0.0032, intercept: 0.1587, impKpr: 2.13, impApr: 0.42, impIntercept: -0.41 });
  });

  it("worked example with estimated Impact", () => {
    const r = rating2Approx({ rounds: 24, kills: 22, deaths: 15, assists: 4, adr: 88.5, kast: 75 });
    expect(r.impactEstimated).toBe(true);
    expect(r.impact).toBeCloseTo(2.13 * (22 / 24) + 0.42 * (4 / 24) - 0.41, 12); // 1.6125
    expect(r.rating).toBeCloseTo(0.0073 * 75 + 0.3591 * (22 / 24) - 0.5329 * (15 / 24) + 0.2372 * 1.6125 + 0.0032 * 88.5 + 0.1587, 10);
    expect(Math.round(r.rating * 100) / 100).toBe(1.37);
  });

  it("uses a supplied Impact as-is", () => {
    const r = rating2Approx({ rounds: 20, kills: 20, deaths: 10, adr: 100, kast: 80, impact: 1.5 });
    expect(r.impactEstimated).toBe(false);
    expect(r.rating).toBeCloseTo(0.0073 * 80 + 0.3591 * 1 - 0.5329 * 0.5 + 0.2372 * 1.5 + 0.0032 * 100 + 0.1587, 12); // 1.50875
  });
});

describe("input validation", () => {
  it("requires sane basics", () => {
    expect(estimate({ rounds: 0, kills: 0, deaths: 0 }).ok).toBe(false);
    expect(estimate({ rounds: 10, kills: -1, deaths: 0 }).ok).toBe(false);
    expect(estimate({ rounds: 10, kills: 2.5, deaths: 0 }).ok).toBe(false);
    expect(estimate({ rounds: 10, kills: 5, deaths: 11 }).ok).toBe(false);
    expect(estimate({ rounds: 10, kills: 51, deaths: 0 }).ok).toBe(false);
    expect(estimate({ rounds: 10, kills: 5, deaths: 5, kast: 120, adr: 80 }).ok).toBe(false);
  });

  it("explains what is missing instead of guessing", () => {
    const r = estimate({ rounds: 10, kills: 5, deaths: 5 });
    if (!r.ok) throw new Error(r.error);
    expect(r.r1).toBeNull();
    expect(r.r1Missing).toMatch(/1K–5K/);
    expect(r.r2).toBeNull();
    expect(r.r2Missing).toMatch(/ADR and KAST/);
  });

  it("rejects multi-kill rounds that do not add up to the kills", () => {
    const r = estimate({ rounds: 10, kills: 6, deaths: 5, k1: 2, k2: 1 });
    if (!r.ok) throw new Error(r.error);
    expect(r.r1).toBeNull();
    expect(r.r1Missing).toMatch(/account for 4 kills/);
    const ok = estimate({ rounds: 10, kills: 4, deaths: 5, k1: 2, k2: 1 });
    if (!ok.ok) throw new Error(ok.error);
    expect(ok.r1?.rating).toBeGreaterThan(0);
  });
});
