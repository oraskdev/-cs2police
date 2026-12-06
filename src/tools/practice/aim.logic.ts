import type { Rng } from "./rng";

export const HISTORY_KEY = "cs2p:aim-history";
export const HISTORY_VERSION = 1;
export const HISTORY_LIMIT = 200;

export type AimMode = "gridshot" | "flick" | "reaction";
export type AimSize = "small" | "medium" | "large";
export type AimInput = "pointer" | "keyboard";
export type AimDuration = 30 | 60;

export const MODES: Record<AimMode, { label: string; targets: number; blurb: string }> = {
  gridshot: { label: "Gridshot-style", targets: 3, blurb: "Three targets at once. Each hit is replaced straight away." },
  flick: { label: "Flick", targets: 1, blurb: "One target at a random position. Hit it and the next one appears elsewhere." },
  reaction: { label: "Reaction", targets: 1, blurb: "One target that appears after a short random pause. Wait for it, then hit it." },
};

/** Target radius in CSS pixels. */
export const SIZES: Record<AimSize, { label: string; radius: number }> = {
  small: { label: "Small", radius: 16 },
  medium: { label: "Medium", radius: 24 },
  large: { label: "Large", radius: 34 },
};

export const DURATIONS: AimDuration[] = [30, 60];

export type Target = { id: number; x: number; y: number; r: number; bornAt: number };

/**
 * Place a target fully inside the arena without overlapping existing targets.
 * Falls back to the last candidate if the arena is too crowded to separate them.
 */
export function spawnTarget(arena: { w: number; h: number }, r: number, existing: readonly Target[], rng: Rng, id: number, now: number): Target {
  const pad = r + 4;
  const spanX = Math.max(0, arena.w - pad * 2);
  const spanY = Math.max(0, arena.h - pad * 2);
  let x = arena.w / 2;
  let y = arena.h / 2;
  for (let attempt = 0; attempt < 40; attempt++) {
    x = pad + rng() * spanX;
    y = pad + rng() * spanY;
    const clear = existing.every((t) => Math.hypot(t.x - x, t.y - y) >= t.r + r + 8);
    if (clear) break;
  }
  return { id, x, y, r, bornAt: now };
}

/** Index of the target under the point, or -1. `slop` enlarges the hit area slightly for touch input. */
export function hitIndex(targets: readonly Target[], px: number, py: number, slop = 0): number {
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    if (Math.hypot(t.x - px, t.y - py) <= t.r + slop) return i;
  }
  return -1;
}

export const HIT_POINTS = 100;
export const MISS_PENALTY = 50;
export const SPEED_BONUS_MAX = 100;
export const SPEED_BONUS_WINDOW_MS = 1000;

/** Points for one hit: 100 plus up to 100 bonus that falls linearly to zero at one second. */
export function hitPoints(timeToHitMs: number): number {
  const t = Math.max(0, timeToHitMs);
  const bonus = Math.max(0, SPEED_BONUS_MAX * (1 - t / SPEED_BONUS_WINDOW_MS));
  return HIT_POINTS + Math.round(bonus);
}

export function accuracyPct(hits: number, misses: number): number {
  const shots = hits + misses;
  if (shots <= 0) return 0;
  return Math.round((hits / shots) * 1000) / 10;
}

export type SessionStats = { hits: number; misses: number; accuracy: number; avgTimeToHit: number | null; score: number };

/** Session totals from the list of time-to-hit values (ms) and the number of misses. Score never goes below zero. */
export function sessionStats(hitTimes: readonly number[], misses: number): SessionStats {
  const hits = hitTimes.length;
  const raw = hitTimes.reduce((s, t) => s + hitPoints(t), 0) - misses * MISS_PENALTY;
  return {
    hits,
    misses,
    accuracy: accuracyPct(hits, misses),
    avgTimeToHit: hits ? Math.round(hitTimes.reduce((s, t) => s + t, 0) / hits) : null,
    score: Math.max(0, raw),
  };
}

export type AimSession = SessionStats & { id: string; at: string; mode: AimMode; duration: AimDuration; size: AimSize; input: AimInput };

export type AimHistory = { v: number; sessions: AimSession[] };

function isSession(s: unknown): s is AimSession {
  if (!s || typeof s !== "object") return false;
  const o = s as Record<string, unknown>;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
  return (
    typeof o.id === "string" && o.id.length > 0 && o.id.length <= 64 &&
    typeof o.at === "string" && !Number.isNaN(Date.parse(o.at)) &&
    typeof o.mode === "string" && o.mode in MODES &&
    typeof o.size === "string" && o.size in SIZES &&
    (o.duration === 30 || o.duration === 60) &&
    (o.input === "pointer" || o.input === "keyboard") &&
    num(o.hits) && num(o.misses) && num(o.score) && num(o.accuracy) && (o.accuracy as number) <= 100 &&
    (o.avgTimeToHit === null || num(o.avgTimeToHit))
  );
}

/** Parse stored or imported history. Invalid entries are dropped; duplicates by id are removed; oldest first. */
export function parseHistory(raw: string | null | undefined): AimSession[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  const list = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as AimHistory).sessions) ? (data as AimHistory).sessions : [];
  const seen = new Set<string>();
  const out: AimSession[] = [];
  for (const s of list) {
    if (!isSession(s) || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: s.id, at: s.at, mode: s.mode, duration: s.duration, size: s.size, input: s.input, hits: s.hits, misses: s.misses, accuracy: s.accuracy, avgTimeToHit: s.avgTimeToHit, score: s.score });
  }
  out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return out.slice(-HISTORY_LIMIT);
}

export function serializeHistory(sessions: readonly AimSession[]): string {
  return JSON.stringify({ v: HISTORY_VERSION, sessions: sessions.slice(-HISTORY_LIMIT) } satisfies AimHistory);
}

export function addSession(sessions: readonly AimSession[], s: AimSession): AimSession[] {
  return parseHistory(JSON.stringify([...sessions.filter((x) => x.id !== s.id), s]));
}

/** Merge imported sessions into existing ones (same id = same session). */
export function mergeHistory(a: readonly AimSession[], b: readonly AimSession[]): AimSession[] {
  return parseHistory(JSON.stringify([...a, ...b]));
}

/**
 * Trailing moving average. Entry i is the mean of the last `window` non-null values up to and including i,
 * or null when there is no value in that window.
 */
export function movingAverage(values: readonly (number | null)[], window = 7): (number | null)[] {
  const w = Math.max(1, Math.floor(window));
  return values.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - w + 1); j <= i; j++) {
      const v = values[j];
      if (v !== null && Number.isFinite(v)) { sum += v; n++; }
    }
    return n ? Math.round((sum / n) * 10) / 10 : null;
  });
}

export type PersonalBest = { mode: AimMode; sessions: number; bestScore: number; bestAccuracy: number; fastestAvg: number | null };

/** Bests per mode. Sessions with no hits never set a best time. */
export function personalBests(sessions: readonly AimSession[]): PersonalBest[] {
  const out: PersonalBest[] = [];
  for (const mode of Object.keys(MODES) as AimMode[]) {
    const own = sessions.filter((s) => s.mode === mode);
    if (!own.length) continue;
    const times = own.map((s) => s.avgTimeToHit).filter((t): t is number => t !== null && t > 0);
    out.push({
      mode,
      sessions: own.length,
      bestScore: Math.max(...own.map((s) => s.score)),
      bestAccuracy: Math.max(...own.map((s) => s.accuracy)),
      fastestAvg: times.length ? Math.min(...times) : null,
    });
  }
  return out;
}

/** "Nice" axis bounds and ticks for a chart: 0-based for values where zero is meaningful. */
export function axisTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max <= min) max = min + 1;
  const rough = (max - min) / count;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? rough;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}
