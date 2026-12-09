import { z } from "zod";
import { MAPS } from "@/content/maps";
import { GRENADE_TYPES, LINEUP_MAPS } from "@/content/lineups/types";
import { DIFFICULTY_IDS, PATTERN_IDS, PATTERNS, intervalMs, scoreSpray, type Difficulty, type PatternId } from "@/tools/training/recoil.logic";
import { TRIALS } from "@/tools/practice/reaction.logic";
import { accuracyPct } from "@/tools/practice/aim.logic";

/**
 * Training result kinds and their server-side plausibility rules. Pure module: used by the API to reject
 * implausible submissions and by the browser to avoid storing results the server would refuse.
 */
export const TRAINING_KINDS = ["reaction", "aim", "callouts", "recoil", "spray", "lineups"] as const;
export type TrainingKind = (typeof TRAINING_KINDS)[number];

export const KIND_LABEL: Record<TrainingKind, string> = {
  reaction: "Reaction time", aim: "Aim trainer", callouts: "Callout quiz", recoil: "Recoil control", spray: "Spray pattern", lineups: "Lineup quiz",
};
/** Unit shown after a score. */
export const KIND_UNIT: Record<TrainingKind, string> = { reaction: "ms", aim: "pts", callouts: "correct", recoil: "/100", spray: "/100", lineups: "correct" };
/** Reaction time is the only kind where a lower score is better. */
export const LOWER_IS_BETTER: Record<TrainingKind, boolean> = { reaction: true, aim: false, callouts: false, recoil: false, spray: false, lineups: false };
export const KIND_TOOL: Record<TrainingKind, string> = {
  reaction: "/reaction-time-test", aim: "/cs2-aim-trainer", callouts: "/cs2-callout-trainer", recoil: "/cs2-recoil-control-trainer", spray: "/cs2-spray-pattern-trainer", lineups: "/cs2-smoke-lineup-trainer",
};

/** Fastest single reaction we accept. Anything quicker is anticipation or automation, not a human reaction. */
export const MIN_REACTION_MS = 80;
export const MAX_DURATION_MS = 2 * 3600_000;

export type TrainingInput = { kind: TrainingKind; score: number; durationMs: number; detail: Record<string, unknown> };
export type TrainingRecord = TrainingInput & { id: string; at: string };

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const mapSlugs = MAPS.map((m) => m.slug) as [string, ...string[]];

const DETAIL = {
  reaction: z.object({ times: z.array(int(MIN_REACTION_MS, 3000)).length(TRIALS) }).strict(),
  aim: z.object({
    mode: z.enum(["gridshot", "flick", "reaction"]), size: z.enum(["small", "medium", "large"]), duration: z.union([z.literal(30), z.literal(60)]),
    input: z.enum(["pointer", "keyboard"]), hits: int(0, 1000), misses: int(0, 2000), accuracy: num(0, 100), avgTimeToHit: int(MIN_REACTION_MS, 60_000).nullable(),
  }).strict(),
  callouts: z.object({ map: z.enum(mapSlugs), asked: int(1, 100), bestStreak: int(0, 100) }).strict(),
  recoil: z.object({ pattern: z.enum(PATTERN_IDS as [PatternId, ...PatternId[]]), difficulty: z.enum(DIFFICULTY_IDS as [Difficulty, ...Difficulty[]]), devs: z.array(num(0, 2000)).min(1).max(40) }).strict(),
  lineups: z.object({ map: z.enum(LINEUP_MAPS), type: z.enum(GRENADE_TYPES as ["smoke", "flash", "molotov", "he"]), asked: int(1, 50) }).strict(),
};

export const InputSchema = z.object({
  kind: z.enum(TRAINING_KINDS),
  score: num(0, 100_000),
  durationMs: int(0, MAX_DURATION_MS),
  detail: z.record(z.string(), z.unknown()),
});

export type Verdict = { ok: true; value: TrainingInput } | { ok: false; reason: string };
const no = (reason: string): Verdict => ({ ok: false, reason });

/**
 * Checks that a submitted result could have come from a person using our tools: shape, ranges, internal
 * consistency (scores are recomputed where possible) and minimum durations. Anything else is rejected.
 */
export function validateResult(raw: unknown): Verdict {
  const base = InputSchema.safeParse(raw);
  if (!base.success) return no("Malformed result.");
  const { kind, score, durationMs, detail } = base.data;
  switch (kind) {
    case "reaction": {
      const d = DETAIL.reaction.safeParse(detail);
      if (!d.success) return no(`Each of the ${TRIALS} reaction times must be a whole number between ${MIN_REACTION_MS} and 3000 ms.`);
      const avg = Math.round(d.data.times.reduce((s, t) => s + t, 0) / TRIALS);
      if (Math.abs(score - avg) > 1) return no("Average does not match the trials.");
      // Every trial waits at least 1.5 s before the signal.
      if (durationMs < TRIALS * 1500 + d.data.times.reduce((s, t) => s + t, 0) - 50) return no("Finished faster than the test allows.");
      return { ok: true, value: { kind, score: avg, durationMs, detail: d.data } };
    }
    case "aim": {
      const d = DETAIL.aim.safeParse(detail);
      if (!d.success) return no("Invalid aim session details.");
      const a = d.data;
      if (Math.abs(a.accuracy - accuracyPct(a.hits, a.misses)) > 0.15) return no("Accuracy does not match hits and misses.");
      if ((a.hits === 0) !== (a.avgTimeToHit === null)) return no("Average time to hit does not match hits.");
      if (a.hits > a.duration * 8) return no("More hits than a person can make in that time.");
      if (a.hits + a.misses > a.duration * 20) return no("Too many clicks for the session length.");
      if (score < Math.max(0, a.hits * 100 - a.misses * 50) - 0.5 || score > Math.max(0, a.hits * 200 - a.misses * 50) + 0.5) return no("Score is outside the possible range.");
      if (durationMs > a.duration * 1000 + 5000 || durationMs < 1000) return no("Session length does not match.");
      return { ok: true, value: { kind, score: Math.round(score), durationMs, detail: a } };
    }
    case "callouts": {
      const d = DETAIL.callouts.safeParse(detail);
      if (!d.success) return no("Invalid quiz details.");
      const c = d.data;
      const total = MAPS.find((m) => m.slug === c.map)!.callouts.length;
      if (c.asked > total) return no("More questions than the map has callouts.");
      if (!Number.isInteger(score) || score > c.asked || c.bestStreak > score) return no("Score does not match the quiz.");
      if (durationMs < c.asked * 400) return no("Answered faster than the questions can be read.");
      return { ok: true, value: { kind, score, durationMs, detail: c } };
    }
    case "recoil":
    case "spray": {
      const d = DETAIL.recoil.safeParse(detail);
      if (!d.success) return no("Invalid spray details.");
      const { pattern, difficulty, devs } = d.data;
      if (devs.length > PATTERNS[pattern].bullets) return no("More bullets than the pattern has.");
      const s = scoreSpray(devs, pattern, difficulty);
      if (Math.abs(s.score - score) > 0.15) return no("Score does not match the per-bullet deviations.");
      // A spray of ten or more bullets with every bullet essentially dead-centre is not human mouse control.
      if (devs.length >= 10 && devs.every((v) => v < 0.5)) return no("Implausibly perfect spray.");
      if (durationMs < (devs.length - 1) * intervalMs(pattern, difficulty) * 0.9) return no("Spray finished faster than the fire rate allows.");
      return { ok: true, value: { kind, score: s.score, durationMs, detail: { pattern, difficulty, devs: devs.map((v) => Math.round(v * 10) / 10) } } };
    }
    case "lineups": {
      const d = DETAIL.lineups.safeParse(detail);
      if (!d.success) return no("Invalid lineup quiz details.");
      if (!Number.isInteger(score) || score > d.data.asked) return no("Score does not match the quiz.");
      if (durationMs < d.data.asked * 500) return no("Answered faster than the questions can be read.");
      return { ok: true, value: { kind, score, durationMs, detail: d.data } };
    }
  }
}

/** True when `a` is a better score than `b` for this kind. */
export function better(kind: TrainingKind, a: number, b: number): boolean {
  return LOWER_IS_BETTER[kind] ? a < b : a > b;
}

export function formatScore(kind: TrainingKind, score: number): string {
  if (kind === "reaction") return `${Math.round(score)} ms`;
  if (kind === "aim") return `${Math.round(score).toLocaleString("en-US")} pts`;
  if (kind === "recoil" || kind === "spray") return `${score.toFixed(1)}/100`;
  return `${Math.round(score)} correct`;
}
