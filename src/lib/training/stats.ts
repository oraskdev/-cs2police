import { TRAINING_KINDS, better, type TrainingKind } from "./kinds";

/** Minimal shape the statistics need; works for server rows and browser-stored records alike. */
export type Rec = { kind: TrainingKind; score: number; at: string | Date; detail?: unknown };

const DAY = 86400_000;

/** UTC calendar date (YYYY-MM-DD). All training days, streaks and daily challenges use UTC. */
export function utcDay(d: string | Date | number): string {
  return new Date(d).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return utcDay(Date.parse(`${day}T00:00:00Z`) + n * DAY);
}

/** Monday (UTC) of the ISO week containing the date. */
export function weekStart(d: string | Date | number): string {
  const t = new Date(d);
  const dow = (t.getUTCDay() + 6) % 7; // Monday = 0
  return utcDay(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - dow * DAY);
}

export function monthKey(d: string | Date | number): string {
  return new Date(d).toISOString().slice(0, 7);
}

export type Streaks = { current: number; longest: number; days: number; trainedToday: boolean };

/**
 * Training streak: consecutive UTC days with at least one result. The current streak is still alive when the
 * last training day is yesterday (today is not over yet), and is 0 once a whole day has been missed.
 */
export function streaks(days: Iterable<string>, today: string): Streaks {
  const set = new Set(days);
  const sorted = [...set].sort();
  let longest = 0, run = 0, prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  const trainedToday = set.has(today);
  let cursor = trainedToday ? today : addDays(today, -1);
  let current = 0;
  while (set.has(cursor)) { current++; cursor = addDays(cursor, -1); }
  return { current, longest, days: set.size, trainedToday };
}

export function trainingDays(recs: readonly Rec[]): string[] {
  return [...new Set(recs.map((r) => utcDay(r.at)))];
}

export type PB = { kind: TrainingKind; best: number; sessions: number; at: string; previousBest: number | null };

/** Personal best per kind, plus the best that stood before it (null when the first result is still the best). */
export function personalBests(recs: readonly Rec[]): PB[] {
  const out: PB[] = [];
  for (const kind of TRAINING_KINDS) {
    const own = recs.filter((r) => r.kind === kind).sort((a, b) => +new Date(a.at) - +new Date(b.at));
    if (!own.length) continue;
    let best = own[0], prev: number | null = null;
    for (const r of own.slice(1)) if (better(kind, r.score, best.score)) { prev = best.score; best = r; }
    out.push({ kind, best: best.score, sessions: own.length, at: utcDay(best.at), previousBest: prev });
  }
  return out;
}

/** True when some result beat an earlier personal best of the same kind. */
export function improvedPersonalBest(recs: readonly Rec[]): boolean {
  return personalBests(recs).some((p) => p.previousBest !== null);
}

export type Bucket = { key: string; label: string; count: number };

/** Sessions per ISO week for the last `n` weeks, oldest first (including the current week). */
export function weeklySeries(recs: readonly Rec[], today: string, n = 8): Bucket[] {
  const thisWeek = weekStart(today);
  const keys = Array.from({ length: n }, (_, i) => addDays(thisWeek, -7 * (n - 1 - i)));
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const r of recs) { const k = weekStart(r.at); if (counts.has(k)) counts.set(k, counts.get(k)! + 1); }
  return keys.map((k) => ({ key: k, label: new Date(`${k}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), count: counts.get(k)! }));
}

/** Sessions per calendar month for the last `n` months, oldest first. */
export function monthlySeries(recs: readonly Rec[], today: string, n = 6): Bucket[] {
  const [y, m] = today.split("-").map(Number);
  const keys = Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); });
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const r of recs) { const k = monthKey(r.at); if (counts.has(k)) counts.set(k, counts.get(k)! + 1); }
  return keys.map((k) => ({ key: k, label: new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), count: counts.get(k)! }));
}

/** The last `n` scores of one kind, oldest first, for a trend line. */
export function scoreTrend(recs: readonly Rec[], kind: TrainingKind, n = 20): { at: string; score: number }[] {
  return recs.filter((r) => r.kind === kind).sort((a, b) => +new Date(a.at) - +new Date(b.at)).slice(-n).map((r) => ({ at: utcDay(r.at), score: r.score }));
}

export const WEEKLY_GOAL_MIN = 1;
export const WEEKLY_GOAL_MAX = 50;
export const WEEKLY_GOAL_DEFAULT = 5;

export function weeklyGoalProgress(recs: readonly Rec[], today: string, goal: number): { done: number; goal: number; pct: number } {
  const wk = weekStart(today);
  const done = recs.filter((r) => weekStart(r.at) === wk).length;
  const g = Math.min(WEEKLY_GOAL_MAX, Math.max(WEEKLY_GOAL_MIN, Math.round(goal)));
  return { done, goal: g, pct: Math.min(100, Math.round((done / g) * 100)) };
}

/** Total callout quiz questions answered (for the "100 callouts" achievement). */
export function calloutsAnswered(recs: readonly Rec[]): number {
  return recs.reduce((n, r) => {
    if (r.kind !== "callouts") return n;
    const asked = (r.detail as { asked?: unknown } | undefined)?.asked;
    return n + (typeof asked === "number" && Number.isFinite(asked) ? asked : 0);
  }, 0);
}
