import type { GrenadeType, Lineup } from "@/content/lineups/types";
import { shuffle, type Rng } from "../practice/rng";

export function normalizeQuery(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/** Filter lineups by map, grenade type and free text (name and notes), sorted by name. */
export function filterLineups(all: readonly Lineup[], f: { map?: string; type?: GrenadeType | ""; q?: string; jump?: "any" | "jump" | "standing" }): Lineup[] {
  const q = normalizeQuery(f.q ?? "");
  const words = q ? q.split(" ") : [];
  return all
    .filter((l) => (!f.map || l.map === f.map) && (!f.type || l.type === f.type))
    .filter((l) => !f.jump || f.jump === "any" || (f.jump === "jump" ? l.jump : !l.jump))
    .filter((l) => { if (!words.length) return true; const hay = normalizeQuery(`${l.name} ${l.standNote} ${l.aimNote}`); return words.every((w) => hay.includes(w)); })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export type Projection = { w: number; h: number; pad: number; minX: number; minY: number; scale: number };

/**
 * Fits the top-down (x, y) world coordinates of every standing and landing point of a map into a w x h box.
 * World +y is north, so it is drawn upward. The plot is a relative scatter, not a map image.
 */
export function projection(lineups: readonly Lineup[], w = 600, h = 600, pad = 24): Projection {
  const xs = lineups.flatMap((l) => [l.stand[0], l.land[0]]);
  const ys = lineups.flatMap((l) => [l.stand[1], l.land[1]]);
  if (!xs.length) return { w, h, pad, minX: 0, minY: 0, scale: 1 };
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((w - pad * 2) / Math.max(1, maxX - minX), (h - pad * 2) / Math.max(1, maxY - minY));
  return { w, h, pad, minX, minY, scale };
}

export function project(p: Projection, pt: readonly number[]): { x: number; y: number } {
  return { x: p.pad + (pt[0] - p.minX) * p.scale, y: p.h - p.pad - (pt[1] - p.minY) * p.scale };
}

/** Horizontal distance from standing spot to landing spot, in world units. */
export function throwDistance(l: Lineup): number {
  return Math.round(Math.hypot(l.land[0] - l.stand[0], l.land[1] - l.stand[1]));
}

export type LineupQuestion = { lineupId: string; answer: string; options: string[] };

/**
 * One "which lineup is this?" question: the lineup's name plus distractor names from the same pool
 * (never another lineup with the same name), shuffled.
 */
export function buildLineupQuestion(pool: readonly Lineup[], target: Lineup, rng: Rng, optionCount = 4): LineupQuestion {
  const key = (s: string) => s.trim().toLowerCase();
  const names = new Map<string, string>();
  for (const l of pool) if (key(l.name) !== key(target.name) && !names.has(key(l.name))) names.set(key(l.name), l.name);
  const distractors = shuffle([...names.values()], rng).slice(0, Math.max(0, optionCount - 1));
  return { lineupId: target.id, answer: target.name, options: shuffle([target.name, ...distractors], rng) };
}

/** A quiz of up to `count` lineups, no lineup asked twice. */
export function buildLineupQuiz(pool: readonly Lineup[], count: number, rng: Rng): LineupQuestion[] {
  const picked = shuffle(pool, rng).slice(0, Math.max(0, Math.min(count, pool.length)));
  return picked.map((l) => buildLineupQuestion(pool, l, rng));
}
