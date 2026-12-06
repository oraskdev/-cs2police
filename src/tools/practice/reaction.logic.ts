import type { Rng } from "./rng";

export const TRIALS = 5;
export const MIN_DELAY_MS = 1500;
export const MAX_DELAY_MS = 4000;
/** Responses faster than this are treated as a lucky guess rather than a reaction. Our own rule, not a medical threshold. */
export const ANTICIPATION_MS = 100;

/** Random wait before the colour change, so the moment cannot be predicted. */
export function randomDelay(rng: Rng = Math.random): number {
  return Math.round(MIN_DELAY_MS + rng() * (MAX_DELAY_MS - MIN_DELAY_MS));
}

export function isAnticipation(ms: number): boolean {
  return ms < ANTICIPATION_MS;
}

export type ReactionSummary = { count: number; average: number; best: number; worst: number; median: number; spread: number };

/** Summary of completed trials in whole milliseconds. Returns null for an empty or invalid list. */
export function summarize(times: readonly number[]): ReactionSummary | null {
  const valid = times.filter((t) => Number.isFinite(t) && t >= 0);
  if (valid.length === 0) return null;
  const sorted = valid.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  return {
    count: valid.length,
    average: Math.round(valid.reduce((s, t) => s + t, 0) / valid.length),
    best: Math.round(best),
    worst: Math.round(worst),
    median: Math.round(median),
    spread: Math.round(worst - best),
  };
}
