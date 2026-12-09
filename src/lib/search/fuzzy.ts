/**
 * Small, dependency-free fuzzy scorer for the universal site search. Runs in the browser (search modal) and on the
 * server (/search page). Pure and deterministic: ties keep index order.
 *
 * A document matches when every meaningful query token matches one of its tokens by, in order of strength:
 * exact token, token prefix, substring, or a typo (Damerau-Levenshtein distance ≤ 1, ≤ 2 for tokens of 8+ chars;
 * only for query tokens of 4+ chars). Title matches weigh far more than keyword or description matches.
 */
import type { SearchDoc } from "./types";

const STOP = new Set(["a", "an", "the", "to", "of", "in", "on", "for", "and", "or", "how", "my", "is", "with", "what", "cs2", "cs", "counter", "strike"]);

export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function tokenize(s: string): string[] {
  const n = normalize(s);
  return n ? n.split(" ") : [];
}

/** Optimal-string-alignment Damerau-Levenshtein distance, giving up (returning max + 1) once it exceeds `max`. */
export function damerauLevenshtein(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (!la || !lb) return Math.max(la, lb);
  let prev2: number[] = new Array(lb + 1).fill(0);
  let prev: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  let cur: number[] = new Array(lb + 1).fill(0);
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[lb];
}

const maxTypos = (len: number) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

/** Strength (0–100) of the best match of one query token against a token list. */
export function tokenScore(q: string, tokens: readonly string[]): number {
  let best = 0;
  const typos = maxTypos(q.length);
  for (const t of tokens) {
    if (t === q) return 100;
    let s = 0;
    if (t.startsWith(q)) s = q.length >= 2 ? 80 : 40;
    else if (q.length >= 3 && t.includes(q)) s = 50;
    else if (typos) {
      const d = damerauLevenshtein(q, t, typos);
      if (d <= typos) s = 64 - 14 * d;
      else if (t.length > q.length) {
        // Partially typed word with a typo, e.g. "chekc" → "checker".
        const dp = damerauLevenshtein(q, t.slice(0, q.length), 1);
        if (dp <= 1) s = 40;
      }
    }
    if (s > best) best = s;
  }
  return best;
}

type Prepared = { doc: SearchDoc; title: string; compact: string; titleTokens: string[]; kwTokens: string[]; descTokens: string[] };

const cache = new WeakMap<readonly SearchDoc[], Prepared[]>();

export function prepare(docs: readonly SearchDoc[]): Prepared[] {
  let p = cache.get(docs);
  if (!p) {
    p = docs.map((doc) => {
      const title = normalize(doc.title);
      return { doc, title, compact: title.replace(/ /g, ""), titleTokens: title ? title.split(" ") : [], kwTokens: tokenize(doc.kw ?? ""), descTokens: tokenize(doc.desc ?? "") };
    });
    cache.set(docs, p);
  }
  return p;
}

const TYPE_BOOST: Record<string, number> = { tool: 25, page: 20, map: 15, guide: 8, command: 5 };

export function scoreDoc(p: Prepared, q: string, qTokens: string[]): number {
  if (!q) return 0;
  let score = 0;
  if (p.title === q) score += 1000;
  else if (p.title.startsWith(q)) score += 500;
  else if (q.length >= 3 && p.title.includes(q)) score += 300;
  else if (q.length >= 4 && p.compact.includes(q.replace(/ /g, ""))) score += 200;

  let matched = 0;
  for (const t of qTokens) {
    const s = Math.max(tokenScore(t, p.titleTokens) * 1, tokenScore(t, p.kwTokens) * 0.6, tokenScore(t, p.descTokens) * 0.25);
    if (s <= 0) {
      if (STOP.has(t)) continue;
      return 0;
    }
    matched++;
    score += s;
  }
  if (!matched && score < 200) return 0;
  return score + (TYPE_BOOST[p.doc.type] ?? 0);
}

export type Hit = { doc: SearchDoc; score: number };

/** Ranked matches, best first. */
export function searchDocs(docs: readonly SearchDoc[], query: string, limit = 40): Hit[] {
  const q = normalize(query);
  if (!q) return [];
  const qTokens = [...new Set(q.split(" "))];
  const hits: Hit[] = [];
  for (const p of prepare(docs)) {
    const score = scoreDoc(p, q, qTokens);
    if (score > 0) hits.push({ doc: p.doc, score });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}

export type HitGroup = { type: string; label: string; hits: Hit[] };

/** Groups ranked hits by type; groups are ordered by their best hit, each capped at `perGroup`. */
export function groupHits(hits: Hit[], labels: Record<string, string>, perGroup = 5): HitGroup[] {
  const map = new Map<string, HitGroup>();
  for (const h of hits) {
    let g = map.get(h.doc.type);
    if (!g) { g = { type: h.doc.type, label: labels[h.doc.type] ?? h.doc.type, hits: [] }; map.set(h.doc.type, g); }
    if (g.hits.length < perGroup) g.hits.push(h);
  }
  return [...map.values()];
}

/** The query as recorded in aggregate analytics: lowercase, trimmed, whitespace collapsed, at most 60 chars. */
export function analyticsQuery(q: string): string {
  return q.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
}
