import { ACTIVE_DUTY_MAPS, getMap } from "@/content/maps";
import { mulberry32 } from "@/tools/practice/rng";
import { MODES, type AimMode } from "@/tools/practice/aim.logic";
import { DIFFICULTY_RANK, PATTERNS, PATTERN_IDS, type Difficulty, type PatternId } from "@/tools/training/recoil.logic";
import type { TrainingKind } from "./kinds";
import { utcDay, type Rec } from "./stats";

/**
 * Daily challenge set. Fully deterministic: the same UTC date always gives the same four challenges for
 * everyone, so it can be computed in the browser and re-checked on the server without storing anything.
 */
export type ChallengeId = "reaction" | "aim" | "callouts" | "recoil";
export type Challenge = {
  id: ChallengeId;
  kind: TrainingKind;
  title: string;
  /** What to do, in one sentence. */
  task: string;
  /** Target per difficulty, as a sentence. */
  goal: Record<Difficulty, string>;
  /** Tool link with the day's settings pre-selected. */
  href: string;
  params: { mode?: AimMode; map?: string; pattern?: PatternId };
};

export const CHALLENGE_DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];

/** Targets. Easy only asks you to finish the drill as set. */
export const TARGETS = {
  reactionAvgMs: { easy: Infinity, normal: 320, hard: 260 },
  aimAccuracy: { easy: 0, normal: 70, hard: 85 },
  calloutsCorrect: { easy: 0, normal: 7, hard: 9 },
  recoilScore: { easy: 0, normal: 50, hard: 65 },
} as const;
export const CALLOUT_QUESTIONS = 10;

/** 32-bit FNV-1a hash of a string, used to seed the day's random choices. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function isDay(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && utcDay(Date.parse(`${s}T00:00:00Z`) || 0) === s;
}

export function dailySet(day: string): Challenge[] {
  if (!isDay(day)) throw new Error(`Invalid day ${day}`);
  const rng = mulberry32(hashSeed(`cs2p-daily:${day}`));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
  const mode = pick(Object.keys(MODES) as AimMode[]);
  const map = pick(ACTIVE_DUTY_MAPS.map((m) => m.slug));
  const pattern = pick(PATTERN_IDS);
  const mapName = getMap(map)?.name ?? map;
  return [
    {
      id: "reaction", kind: "reaction", title: "Reaction: best of five",
      task: "Complete one five-trial set in the reaction time test.",
      goal: { easy: "Finish all five trials.", normal: `Average ${TARGETS.reactionAvgMs.normal} ms or faster.`, hard: `Average ${TARGETS.reactionAvgMs.hard} ms or faster.` },
      href: "/reaction-time-test", params: {},
    },
    {
      id: "aim", kind: "aim", title: `Aim: 30-second ${MODES[mode].label}`,
      task: `Play one 30-second ${MODES[mode].label} session in the aim trainer (any target size).`,
      goal: { easy: "Play the full 30 seconds.", normal: `Finish with ${TARGETS.aimAccuracy.normal}% accuracy or better.`, hard: `Finish with ${TARGETS.aimAccuracy.hard}% accuracy or better.` },
      href: `/cs2-aim-trainer?mode=${mode}&duration=30`, params: { mode },
    },
    {
      id: "callouts", kind: "callouts", title: `Callouts: ${mapName}, ${CALLOUT_QUESTIONS} questions`,
      task: `Answer a ${CALLOUT_QUESTIONS}-question callout quiz on ${mapName}.`,
      goal: { easy: "Answer all ten.", normal: `Get ${TARGETS.calloutsCorrect.normal} or more right.`, hard: `Get ${TARGETS.calloutsCorrect.hard} or more right.` },
      href: `/cs2-callout-trainer?map=${map}&n=${CALLOUT_QUESTIONS}`, params: { map },
    },
    {
      id: "recoil", kind: "recoil", title: `Recoil drill: ${PATTERNS[pattern].label.split(":")[0]}`,
      task: `Fire one full spray of the illustrative ${PATTERNS[pattern].label.split(":")[0].toLowerCase()} pattern in the recoil control trainer, at the difficulty you chose or higher.`,
      goal: { easy: "Hold the trigger for the whole spray.", normal: `Score ${TARGETS.recoilScore.normal}/100 or more on Normal or Hard.`, hard: `Score ${TARGETS.recoilScore.hard}/100 or more on Hard.` },
      href: `/cs2-recoil-control-trainer?pattern=${pattern}`, params: { pattern },
    },
  ];
}

const detailOf = (r: Rec) => (r.detail && typeof r.detail === "object" ? (r.detail as Record<string, unknown>) : {});

/** Does this single result satisfy the challenge at this difficulty? */
export function meetsChallenge(c: Challenge, r: Rec, difficulty: Difficulty): boolean {
  if (r.kind !== c.kind) return false;
  const d = detailOf(r);
  switch (c.id) {
    case "reaction":
      return r.score <= TARGETS.reactionAvgMs[difficulty];
    case "aim":
      return d.mode === c.params.mode && d.duration === 30 && typeof d.accuracy === "number" && d.accuracy >= TARGETS.aimAccuracy[difficulty];
    case "callouts":
      return d.map === c.params.map && d.asked === CALLOUT_QUESTIONS && r.score >= TARGETS.calloutsCorrect[difficulty];
    case "recoil": {
      const devs = Array.isArray(d.devs) ? d.devs : [];
      const diff = d.difficulty as Difficulty | undefined;
      return d.pattern === c.params.pattern && !!diff && diff in DIFFICULTY_RANK && DIFFICULTY_RANK[diff] >= DIFFICULTY_RANK[difficulty]
        && devs.length === PATTERNS[c.params.pattern!].bullets && r.score >= TARGETS.recoilScore[difficulty];
    }
  }
}

export type DayProgress = { day: string; done: Record<ChallengeId, boolean>; complete: boolean; count: number };

/** Which of the day's challenges are complete, using only results recorded on that UTC day. */
export function dayProgress(day: string, recs: readonly Rec[], difficulty: Difficulty): DayProgress {
  const set = dailySet(day);
  const today = recs.filter((r) => utcDay(r.at) === day);
  const done = Object.fromEntries(set.map((c) => [c.id, today.some((r) => meetsChallenge(c, r, difficulty))])) as Record<ChallengeId, boolean>;
  const count = Object.values(done).filter(Boolean).length;
  return { day, done, complete: count === set.length, count };
}

/** Days on which the full daily set was completed at this difficulty. */
export function completedSetDays(recs: readonly Rec[], difficulty: Difficulty): string[] {
  const days = [...new Set(recs.map((r) => utcDay(r.at)))].sort();
  return days.filter((d) => dayProgress(d, recs, difficulty).complete);
}
