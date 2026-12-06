import { ERRORS, type ErrorCategory, type ErrorEntry } from "./errors.data";

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

const STOP = new Set(["the", "a", "an", "to", "of", "is", "in", "on", "and", "or", "your", "you", "my", "i", "for", "with", "cs2", "error", "was", "be", "it", "this", "that", "are", "have", "has", "from", "by", "at", "not", "any"]);

export function tokens(query: string): string[] {
  return normalize(query).split(" ").filter((t) => t.length > 1 && !STOP.has(t));
}

/** Relevance of one entry for a query: phrase match in the message counts most, then words in message, tags, meaning. */
export function scoreEntry(e: ErrorEntry, query: string): number {
  const q = normalize(query);
  if (!q) return 0;
  const msg = normalize(e.message);
  const tags = normalize(e.tags.join(" "));
  const rest = normalize(`${e.meaning} ${e.causes.join(" ")} ${e.key}`);
  let score = 0;
  if (msg === q) score += 200;
  else if (msg.includes(q)) score += 100;
  else if (q.length >= 12 && q.includes(msg)) score += 90;
  const ts = tokens(query);
  if (ts.length === 0) return score;
  let hits = 0;
  for (const t of ts) {
    const inMsg = wordHit(msg, t);
    const inTags = wordHit(tags, t);
    const inRest = wordHit(rest, t);
    if (inMsg || inTags || inRest) hits++;
    score += (inMsg ? 10 : 0) + (inTags ? 6 : 0) + (inRest ? 2 : 0);
  }
  // Require most of the words to appear somewhere, so long pasted messages still match loosely.
  if (hits / ts.length < 0.6 && score < 90) return 0;
  return score;
}

function wordHit(haystack: string, token: string): boolean {
  return (` ${haystack} `).includes(` ${token}`) ;
}

export function searchErrors(query: string, category: ErrorCategory | "all" = "all", list: ErrorEntry[] = ERRORS): ErrorEntry[] {
  const pool = category === "all" ? list : list.filter((e) => e.category === category);
  if (!normalize(query)) return pool;
  return pool
    .map((e, i) => ({ e, i, s: scoreEntry(e, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.e);
}

/** Plain-text version of an entry for the copy button. */
export function entryText(e: ErrorEntry): string {
  return [
    e.message,
    "",
    `What it means: ${e.meaning}`,
    "",
    "Likely causes:",
    ...e.causes.map((c) => `- ${c}`),
    "",
    "What to try, in order:",
    ...e.fixes.map((f, i) => `${i + 1}. ${f}`),
    ...(e.official ? ["", `Official reference: ${e.official.label} — ${e.official.url}`] : []),
  ].join("\n");
}
