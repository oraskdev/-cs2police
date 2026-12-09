import { describe, expect, it } from "vitest";
import { MIN_REACTION_MS, validateResult, better, formatScore } from "@/lib/training/kinds";
import { scoreSpray } from "@/tools/training/recoil.logic";

const reaction = (times: number[], extra: Partial<{ score: number; durationMs: number }> = {}) => ({
  kind: "reaction", score: Math.round(times.reduce((s, t) => s + t, 0) / times.length), durationMs: 20_000, detail: { times }, ...extra,
});
const aim = (o: Record<string, unknown> = {}, score = 1500, durationMs = 30_000) => ({
  kind: "aim", score, durationMs,
  detail: { mode: "gridshot", size: "medium", duration: 30, input: "pointer", hits: 10, misses: 2, accuracy: 83.3, avgTimeToHit: 450, ...o },
});

describe("plausibility validation", () => {
  it("accepts a normal reaction set and rejects anything under the 80 ms floor", () => {
    expect(validateResult(reaction([250, 230, 270, 240, 260])).ok).toBe(true);
    expect(validateResult(reaction([250, 230, 79, 240, 260])).ok).toBe(false);
    expect(validateResult(reaction([MIN_REACTION_MS, 90, 100, 110, 120])).ok).toBe(true);
  });
  it("rejects a reaction average that does not match the trials, a wrong trial count, or an impossibly short test", () => {
    expect(validateResult(reaction([250, 230, 270, 240, 260], { score: 150 })).ok).toBe(false);
    expect(validateResult(reaction([250, 230, 270, 240])).ok).toBe(false);
    expect(validateResult(reaction([250, 230, 270, 240, 260], { durationMs: 3000 })).ok).toBe(false);
  });
  it("checks aim accuracy, hit rate, score range and session length", () => {
    expect(validateResult(aim()).ok).toBe(true);
    expect(validateResult(aim({ accuracy: 101 })).ok).toBe(false);
    expect(validateResult(aim({ accuracy: 50 })).ok).toBe(false); // does not match hits/misses
    expect(validateResult(aim({ hits: 400, misses: 0, accuracy: 100 }, 60_000)).ok).toBe(false); // > 8 hits/s
    expect(validateResult(aim({}, 5000)).ok).toBe(false); // above 10 × 200 − 2 × 50
    expect(validateResult(aim({}, 1500, 120_000)).ok).toBe(false); // longer than a 30 s session
    expect(validateResult(aim({ hits: 0, misses: 0, accuracy: 0, avgTimeToHit: null }, 0)).ok).toBe(true);
    expect(validateResult(aim({ avgTimeToHit: 20 })).ok).toBe(false);
  });
  it("checks callout quizzes against the map and the clock", () => {
    const ok = { kind: "callouts", score: 7, durationMs: 60_000, detail: { map: "mirage", asked: 10, bestStreak: 4 } };
    expect(validateResult(ok).ok).toBe(true);
    expect(validateResult({ ...ok, score: 11 }).ok).toBe(false);
    expect(validateResult({ ...ok, detail: { ...ok.detail, map: "de_fake" } }).ok).toBe(false);
    expect(validateResult({ ...ok, durationMs: 500 }).ok).toBe(false);
    expect(validateResult({ ...ok, detail: { ...ok.detail, bestStreak: 9 } }).ok).toBe(false);
  });
  it("recomputes spray scores from per-bullet deviations and rejects robotic perfection", () => {
    const devs = Array.from({ length: 20 }, (_, i) => 5 + (i % 7) * 4);
    const s = scoreSpray(devs, "climb", "normal").score;
    const base = { kind: "recoil", score: s, durationMs: 3000, detail: { pattern: "climb", difficulty: "normal", devs } };
    expect(validateResult(base).ok).toBe(true);
    expect(validateResult({ ...base, kind: "spray" }).ok).toBe(true);
    expect(validateResult({ ...base, score: s + 5 }).ok).toBe(false);
    expect(validateResult({ ...base, durationMs: 500 }).ok).toBe(false);
    const perfect = Array(20).fill(0);
    expect(validateResult({ ...base, score: 100, detail: { ...base.detail, devs: perfect } }).ok).toBe(false);
    expect(validateResult({ ...base, detail: { ...base.detail, devs: Array(31).fill(5) } }).ok).toBe(false);
  });
  it("rejects unknown kinds, extra detail keys and out-of-range numbers", () => {
    expect(validateResult({ kind: "reports", score: 1, durationMs: 1, detail: {} }).ok).toBe(false);
    expect(validateResult({ ...reaction([250, 230, 270, 240, 260]), detail: { times: [250, 230, 270, 240, 260], target: "76561197960287930" } }).ok).toBe(false);
    expect(validateResult({ kind: "lineups", score: 3, durationMs: -1, detail: { map: "mirage", type: "smoke", asked: 5 } }).ok).toBe(false);
    expect(validateResult(null).ok).toBe(false);
  });
  it("orders scores per kind", () => {
    expect(better("reaction", 200, 250)).toBe(true);
    expect(better("aim", 200, 250)).toBe(false);
    expect(formatScore("recoil", 72.34)).toBe("72.3/100");
  });
});
