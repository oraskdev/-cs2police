import { mulberry32 } from "../practice/rng";

/**
 * Recoil and spray drills.
 *
 * IMPORTANT: every pattern here is an ILLUSTRATIVE TRAINING PATTERN drawn by CS2Police from a simple formula.
 * None of them is, or claims to be, the exact in-game spray of any Counter-Strike 2 weapon. We found no per-bullet
 * pattern data with a clear licence and verifiable provenance (see docs/DATA_SOURCES.md), so we do not ship one.
 *
 * Coordinates are logical canvas units (the drill area is 600 x 450). Negative y is up on screen.
 */

export type PatternId = "rifle" | "smg" | "climb";
export type Difficulty = "easy" | "normal" | "hard";
export type Pt = { x: number; y: number };

export const ARENA = { w: 600, h: 450 } as const;

export type PatternDef = { id: PatternId; label: string; bullets: number; intervalMs: number; blurb: string; at: (i: number) => Pt };

const round1 = (n: number) => Math.round(n * 10) / 10;

export const PATTERNS: Record<PatternId, PatternDef> = {
  rifle: {
    id: "rifle", label: "Rifle-style: climb, then sway left and right", bullets: 30, intervalMs: 100,
    blurb: "Climbs hard for ten bullets, then swings left, then right. Thirty bullets, one every 100 ms.",
    at: (i) => ({ x: i <= 9 ? 2 * i : 18 - 70 * Math.sin((Math.PI * (i - 9)) / 10), y: -(Math.min(i, 9) * 24 + Math.max(0, i - 9) * 2) }),
  },
  smg: {
    id: "smg", label: "SMG-style: short climb, quick sway", bullets: 25, intervalMs: 80,
    blurb: "A shorter climb over seven bullets, then a faster side-to-side sway. Twenty-five bullets, one every 80 ms.",
    at: (i) => ({ x: i <= 7 ? -i : -7 + 35 * Math.sin((Math.PI * (i - 7)) / 6), y: -(Math.min(i, 7) * 18 + Math.max(0, i - 7) * 3) }),
  },
  climb: {
    id: "climb", label: "Steady climb: mostly vertical", bullets: 20, intervalMs: 120,
    blurb: "A steady vertical climb with a small wobble. Twenty bullets, one every 120 ms. A good first drill.",
    at: (i) => ({ x: 6 * Math.sin(i * 1.3), y: -i * 15 }),
  },
};
export const PATTERN_IDS = Object.keys(PATTERNS) as PatternId[];

export const DIFFICULTIES: Record<Difficulty, { label: string; scale: number; speed: number; tolerance: number; jitter: number; blurb: string }> = {
  easy: { label: "Easy", scale: 0.7, speed: 1.4, tolerance: 24, jitter: 0, blurb: "Smaller kicks, 40% slower fire rate and a 24-unit hit circle." },
  normal: { label: "Normal", scale: 1, speed: 1, tolerance: 16, jitter: 0, blurb: "Full-size pattern at the base fire rate and a 16-unit hit circle." },
  hard: { label: "Hard", scale: 1.25, speed: 0.9, tolerance: 10, jitter: 3, blurb: "Larger kicks, 10% faster fire, a 10-unit hit circle and small random kicks you must react to." },
};
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as Difficulty[];
export const DIFFICULTY_RANK: Record<Difficulty, number> = { easy: 0, normal: 1, hard: 2 };

export function intervalMs(p: PatternId, d: Difficulty): number {
  return Math.round(PATTERNS[p].intervalMs * DIFFICULTIES[d].speed);
}

/**
 * Cumulative recoil offset for every bullet (bullet 0 has none). `seed` adds the hard-mode random kicks,
 * which are deterministic for a given seed so a spray can be replayed in tests.
 */
export function recoilOffsets(p: PatternId, d: Difficulty, seed = 1): Pt[] {
  const def = PATTERNS[p];
  const { scale, jitter } = DIFFICULTIES[d];
  const rng = mulberry32(seed);
  let jx = 0, jy = 0;
  const out: Pt[] = [];
  for (let i = 0; i < def.bullets; i++) {
    if (i > 0 && jitter) { jx += (rng() * 2 - 1) * jitter; jy += (rng() * 2 - 1) * jitter; }
    const b = def.at(i);
    out.push({ x: round1(b.x * scale + jx), y: round1(b.y * scale + jy) });
  }
  return out;
}

/** Recoil offset between bullets, linearly interpolated so the drift is visible before the next shot. */
export function recoilAt(offsets: readonly Pt[], interval: number, elapsedMs: number): Pt {
  if (!offsets.length) return { x: 0, y: 0 };
  const f = Math.max(0, elapsedMs) / interval;
  const i = Math.min(Math.floor(f), offsets.length - 1);
  const j = Math.min(i + 1, offsets.length - 1);
  const t = Math.min(1, f - Math.floor(f));
  return { x: offsets[i].x + (offsets[j].x - offsets[i].x) * t, y: offsets[i].y + (offsets[j].y - offsets[i].y) * t };
}

/** Distance between where the bullet went and the target: |recoil + compensation|. */
export function deviation(recoil: Pt, compensation: Pt): number {
  return Math.hypot(recoil.x + compensation.x, recoil.y + compensation.y);
}

/** Points for one bullet: 1 inside the hit circle, falling linearly to 0 at four times its radius. */
export function bulletPoints(dev: number, tolerance: number): number {
  if (!Number.isFinite(dev) || dev < 0) return 0;
  if (dev <= tolerance) return 1;
  return Math.max(0, 1 - (dev - tolerance) / (3 * tolerance));
}

export type SprayScore = { score: number; fired: number; bullets: number; hits: number; meanDev: number; worstDev: number };

/**
 * Score out of 100 for one spray. Unfired bullets (letting go early) score zero, so a short spray cannot
 * beat a full one. Deviations are rounded to 0.1 units before scoring so client and server agree exactly.
 */
export function scoreSpray(devs: readonly number[], p: PatternId, d: Difficulty): SprayScore {
  const bullets = PATTERNS[p].bullets;
  const tol = DIFFICULTIES[d].tolerance;
  const used = devs.slice(0, bullets).map(round1);
  const pts = used.reduce((s, v) => s + bulletPoints(v, tol), 0);
  return {
    score: round1((100 * pts) / bullets),
    fired: used.length,
    bullets,
    hits: used.filter((v) => v <= tol).length,
    meanDev: used.length ? round1(used.reduce((s, v) => s + v, 0) / used.length) : 0,
    worstDev: used.length ? Math.max(...used) : 0,
  };
}

/** Score band shown after a spray. */
export function grade(score: number): string {
  if (score >= 85) return "Excellent control";
  if (score >= 65) return "Good control";
  if (score >= 40) return "Getting there";
  return "Keep practising";
}

/** Moves the virtual crosshair by a raw mouse delta (CSS pixels) converted to logical units. */
export function applyDelta(c: Pt, dx: number, dy: number, sensitivity: number, cssWidth: number): Pt {
  const k = (sensitivity * ARENA.w) / Math.max(1, cssWidth);
  return { x: c.x + dx * k, y: c.y + dy * k };
}
