import type { Callout, GameMap } from "@/content/maps/types";
import { shuffle, type Rng } from "./rng";

export type CalloutHit = { map: { slug: string; name: string }; callout: Callout; matched: "name" | "alias" | "description"; rank: number };

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Search callouts across maps. Ranking: exact name, exact alias, name prefix, alias prefix, name contains,
 * alias contains, then description contains. An empty query returns every callout of the selected map(s).
 */
export function searchCallouts(maps: readonly GameMap[], query: string, mapSlug?: string): CalloutHit[] {
  const q = normalize(query);
  const pool = mapSlug ? maps.filter((m) => m.slug === mapSlug) : maps;
  const hits: CalloutHit[] = [];
  for (const m of pool) {
    for (const callout of m.callouts) {
      const name = normalize(callout.name);
      const aliases = callout.aliases.map(normalize);
      let rank = -1;
      let matched: CalloutHit["matched"] = "name";
      if (!q) rank = 9;
      else if (name === q) rank = 0;
      else if (aliases.includes(q)) { rank = 1; matched = "alias"; }
      else if (name.startsWith(q)) rank = 2;
      else if (aliases.some((a) => a.startsWith(q))) { rank = 3; matched = "alias"; }
      else if (name.includes(q)) rank = 4;
      else if (aliases.some((a) => a.includes(q))) { rank = 5; matched = "alias"; }
      else if (q.length >= 3 && normalize(callout.description).includes(q)) { rank = 6; matched = "description"; }
      if (rank >= 0) hits.push({ map: { slug: m.slug, name: m.name }, callout, matched, rank });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank || a.map.name.localeCompare(b.map.name) || a.callout.name.localeCompare(b.callout.name));
}

export type QuizQuestion = { targetId: string; answer: string; options: string[] };

/** One multiple-choice question: the correct name plus distractors from the same map, shuffled, never repeating a name. */
export function buildQuestion(map: GameMap, targetId: string, rng: Rng, optionCount = 4): QuizQuestion {
  const target = map.callouts.find((c) => c.id === targetId);
  if (!target) throw new Error(`Unknown callout ${targetId} on ${map.slug}`);
  const names = Array.from(new Set(map.callouts.map((c) => c.name))).filter((n) => n !== target.name);
  const distractors = shuffle(names, rng).slice(0, Math.max(0, optionCount - 1));
  return { targetId, answer: target.name, options: shuffle([target.name, ...distractors], rng) };
}

/** A quiz of `count` questions with no zone asked twice (capped at the number of callouts). */
export function buildQuiz(map: GameMap, count: number, rng: Rng): QuizQuestion[] {
  const ids = shuffle(map.callouts.map((c) => c.id), rng).slice(0, Math.max(0, Math.min(count, map.callouts.length)));
  return ids.map((id) => buildQuestion(map, id, rng));
}

export type QuizProgress = { asked: number; correct: number; streak: number; bestStreak: number };

export const EMPTY_PROGRESS: QuizProgress = { asked: 0, correct: 0, streak: 0, bestStreak: 0 };

export function applyAnswer(p: QuizProgress, isCorrect: boolean): QuizProgress {
  const streak = isCorrect ? p.streak + 1 : 0;
  return { asked: p.asked + 1, correct: p.correct + (isCorrect ? 1 : 0), streak, bestStreak: Math.max(p.bestStreak, streak) };
}

export function scorePct(p: QuizProgress): number {
  return p.asked ? Math.round((p.correct / p.asked) * 100) : 0;
}

/** True when two zone rectangles overlap (touching edges do not count). */
export function zonesOverlap(a: Pick<Callout, "x" | "y" | "w" | "h">, b: Pick<Callout, "x" | "y" | "w" | "h">): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
