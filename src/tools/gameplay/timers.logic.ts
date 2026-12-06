import { TIMES } from "./timers.data";

export function defuseTime(hasKit: boolean): number {
  return hasKit ? TIMES.defuseKit : TIMES.defuseNoKit;
}

export type DefuseVerdict = {
  possible: boolean;
  /** Seconds needed to hold the defuse. */
  needed: number;
  /** Bomb time left when the defuse would start (after travelling). */
  startAt: number;
  /** Seconds to spare when the defuse completes; negative means the bomb explodes first. */
  margin: number;
};

/**
 * "Can I still defuse?" The defuse must complete before the bomb timer reaches zero.
 * @param bombRemaining seconds left on the C4 timer right now
 * @param travel seconds you still need before you can start defusing
 */
export function canDefuse(bombRemaining: number, hasKit: boolean, travel = 0): DefuseVerdict {
  const remaining = Number.isFinite(bombRemaining) ? Math.max(0, bombRemaining) : 0;
  const t = Number.isFinite(travel) ? Math.max(0, travel) : 0;
  const needed = defuseTime(hasKit);
  const startAt = Math.max(0, remaining - t);
  const margin = round1(remaining - t - needed);
  return { possible: margin >= 0, needed, startAt: round1(startAt), margin };
}

/** Latest bomb-timer reading at which a defuse can still be started. */
export function lastDefuseStart(hasKit: boolean): number {
  return defuseTime(hasKit);
}

export type BombPhase = "safe" | "kit-only" | "too-late" | "exploded";

/** Classifies the time left on the bomb for someone already standing on it. */
export function bombPhase(remaining: number): BombPhase {
  if (remaining <= 0) return "exploded";
  if (remaining < TIMES.defuseKit) return "too-late";
  if (remaining < TIMES.defuseNoKit) return "kit-only";
  return "safe";
}

export function phaseText(p: BombPhase): string {
  switch (p) {
    case "safe": return "Defuse possible with or without a kit";
    case "kit-only": return "Defuse only possible with a kit";
    case "too-late": return "Too late to defuse: get away from the bomb";
    case "exploded": return "Bomb exploded";
  }
}

/** Remaining seconds on a countdown started at `startedAt` (ms), never negative. */
export function remainingSeconds(total: number, startedAt: number, now: number): number {
  return Math.max(0, total - (now - startedAt) / 1000);
}

/** m:ss for whole clocks, s.s for values under ten seconds when `tenths` is set. */
export function formatClock(seconds: number, tenths = false): string {
  const s = Math.max(0, seconds);
  if (tenths && s < 10) return `${(Math.floor(s * 10) / 10).toFixed(1)} s`;
  const whole = Math.ceil(s - 1e-9);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Second marks at which a screen reader announcement is made during the bomb countdown. */
export const ANNOUNCE_AT = [40, 30, 20, 15, 10, 5, 0] as const;

/** Returns the mark crossed between two readings, if any (so each mark is announced once). */
export function crossedMark(prev: number, next: number, marks: readonly number[] = ANNOUNCE_AT): number | null {
  for (const m of marks) if (prev > m && next <= m) return m;
  return null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
