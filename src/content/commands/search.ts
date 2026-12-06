import type { CommandCategory } from "./types";

/** The slim shape the search UI works on (safe to send to the browser for the whole list). */
export type CommandSearchItem = {
  name: string;
  slug: string;
  category: CommandCategory;
  type: "cvar" | "command";
  summary: string;
  defaultValue?: string;
  requiresCheats: boolean;
};

export function toSearchItem(c: CommandSearchItem): CommandSearchItem {
  return {
    name: c.name,
    slug: c.slug,
    category: c.category,
    type: c.type,
    summary: c.summary,
    ...(c.defaultValue !== undefined ? { defaultValue: c.defaultValue } : {}),
    requiresCheats: c.requiresCheats,
  };
}

/** Lowercase, treat underscores, hyphens and plus signs as spaces so "crosshair gap" finds cl_crosshair_gap. */
export function normalizeQuery(text: string): string {
  return text.toLowerCase().replace(/[_\-+]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Relevance of one item for a query. 0 means no match.
 * Every word of the query must appear in the name or the summary; name matches rank far above summary matches.
 */
export function scoreCommand(item: CommandSearchItem, query: string): number {
  const q = normalizeQuery(query);
  if (!q) return 1;
  const rawName = item.name.toLowerCase();
  const name = normalizeQuery(item.name);
  const summary = normalizeQuery(item.summary);
  const rawQuery = query.trim().toLowerCase();

  let score = 0;
  if (rawName === rawQuery || name === q) score += 1000;
  else if (rawName.startsWith(rawQuery) || name.startsWith(q)) score += 400;
  else if (rawName.includes(rawQuery) || name.includes(q)) score += 250;

  const nameWords = name.split(" ");
  for (const word of q.split(" ")) {
    if (nameWords.includes(word)) score += 60;
    else if (name.includes(word)) score += 40;
    else if (summary.includes(word)) score += 8;
    else return 0;
  }
  return score;
}

/**
 * Filter by category and query, best match first. With an empty query the original order is kept.
 * Pure and deterministic: ties keep input order.
 */
export function searchCommands<T extends CommandSearchItem>(items: readonly T[], query: string, category: CommandCategory | "all" = "all"): T[] {
  const inCategory = category === "all" ? items : items.filter((i) => i.category === category);
  if (!normalizeQuery(query)) return [...inCategory];
  return inCategory
    .map((item, index) => ({ item, index, score: scoreCommand(item, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.item);
}
