import type { GscRow } from "./admin/gsc-core";

/**
 * Growth intelligence from Search Console and on-site data. Every function here is pure and works only on
 * numbers Google (or our own Event table) reported; nothing is estimated, projected or promised.
 */

export type QRow = { query: string; clicks: number; impressions: number; ctr: number; position: number };
export type QPRow = QRow & { path: string };
export type PRow = { path: string; clicks: number; impressions: number; ctr: number; position: number };

export const toQ = (rows: GscRow[]): QRow[] => rows.filter((r) => r.keys?.[0]).map((r) => ({ query: r.keys![0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
export const toP = (rows: GscRow[], pathOf: (u: string) => string): PRow[] => rows.filter((r) => r.keys?.[0]).map((r) => ({ path: pathOf(r.keys![0]), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
export const toQP = (rows: GscRow[], pathOf: (u: string) => string): QPRow[] => rows.filter((r) => (r.keys?.length ?? 0) >= 2).map((r) => ({ query: r.keys![0], path: pathOf(r.keys![1]), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));

/** Queries whose daily impressions in the recent window are new, or at least 3× the earlier daily rate. */
export function emergingQueries(recent: QRow[], earlier: QRow[], recentDays: number, earlierDays: number, minImpr = 5) {
  const before = new Map(earlier.map((r) => [r.query, r]));
  return recent
    .filter((r) => r.impressions >= minImpr)
    .map((r) => {
      const b = before.get(r.query);
      const rateNow = r.impressions / recentDays, rateBefore = (b?.impressions ?? 0) / earlierDays;
      return { ...r, earlierImpressions: b?.impressions ?? 0, growth: rateBefore > 0 ? rateNow / rateBefore : null };
    })
    .filter((r) => r.growth === null || r.growth >= 3)
    .sort((a, b) => b.impressions - a.impressions);
}

/** Query + page pairs ranking on page 2–3 (average position 11–30), most impressions first. */
export function positionBand(rows: QPRow[], from = 11, to = 30, minImpr = 3) {
  return rows.filter((r) => r.position >= from && r.position <= to && r.impressions >= minImpr).sort((a, b) => b.impressions - a.impressions);
}

/** Pages that lost a clear share of clicks or impressions against the previous 28 days. */
export function decliningPages(cur: PRow[], prev: PRow[]) {
  const now = new Map(cur.map((r) => [r.path, r]));
  return prev
    .map((p) => {
      const c = now.get(p.path) ?? { path: p.path, clicks: 0, impressions: 0, ctr: 0, position: 0 };
      const clickDrop = p.clicks >= 5 && c.clicks <= p.clicks * 0.7;
      const imprDrop = p.impressions >= 100 && c.impressions <= p.impressions * 0.6;
      return clickDrop || imprDrop ? { path: p.path, before: p, after: c, reason: clickDrop ? "clicks" : "impressions" } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.before.impressions - b.after.impressions - (a.before.impressions - a.after.impressions));
}

const STOP = new Set(["cs2", "cs", "counter", "strike", "the", "a", "an", "how", "to", "in", "for", "of", "and", "is", "what", "do", "i", "my", "on", "with", "2", "go", "csgo"]);
export const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));

/**
 * Content gaps: queries with real impressions where our best page ranks beyond 20 and no page title covers the
 * query's main words. These are candidates for a dedicated, genuinely useful page; not a target to publish thin pages.
 */
export function contentGaps(rows: QPRow[], titles: { path: string; title: string | null }[], minImpr = 10) {
  const best = new Map<string, QPRow & { totalImpr: number }>();
  for (const r of rows) {
    const b = best.get(r.query);
    const total = (b?.totalImpr ?? 0) + r.impressions;
    if (!b || r.position < b.position) best.set(r.query, { ...r, totalImpr: total });
    else b.totalImpr = total;
  }
  const titleTokens = titles.map((t) => ({ path: t.path, toks: new Set(tokens(t.title ?? "")) }));
  return [...best.values()]
    .filter((r) => r.totalImpr >= minImpr && r.position > 20)
    .filter((r) => {
      const q = tokens(r.query);
      if (!q.length) return false;
      return !titleTokens.some((t) => q.filter((w) => t.toks.has(w)).length / q.length >= 0.75);
    })
    .sort((a, b) => b.totalImpr - a.totalImpr);
}

/**
 * Internal link opportunities: pages that already earn impressions on page 1–3 (position 5–30) but receive few
 * contextual links from other pages' main content. Suggests source pages whose title shares the page's top-query words.
 */
export function linkOpportunities(pages: PRow[], audited: { path: string; title: string | null; links: string[] }[], topQuery: Map<string, string>, maxInlinks = 2) {
  const inbound = new Map<string, Set<string>>();
  for (const a of audited) for (const l of a.links) if (l !== a.path) (inbound.get(l) ?? inbound.set(l, new Set()).get(l)!).add(a.path);
  return pages
    .filter((p) => p.position >= 5 && p.position <= 30 && p.impressions >= 20)
    .map((p) => {
      const n = inbound.get(p.path)?.size ?? 0;
      const q = topQuery.get(p.path);
      const words = new Set(tokens(q ?? ""));
      const sources = words.size
        ? audited.filter((a) => a.path !== p.path && !a.links.includes(p.path) && tokens(a.title ?? "").some((w) => words.has(w))).slice(0, 5).map((a) => a.path)
        : [];
      return { ...p, inlinks: n, topQuery: q ?? null, sources };
    })
    .filter((p) => p.inlinks <= maxInlinks)
    .sort((a, b) => b.impressions - a.impressions);
}

/** Device split with an explicit flag when mobile clearly underperforms desktop. */
export function deviceSplit(rows: GscRow[]) {
  const by = new Map(rows.filter((r) => r.keys?.[0]).map((r) => [r.keys![0].toUpperCase(), r]));
  const m = by.get("MOBILE"), d = by.get("DESKTOP");
  const issues: string[] = [];
  if (m && d && m.impressions >= 50 && d.impressions >= 50) {
    if (m.position - d.position >= 3) issues.push(`Mobile ranks ${(m.position - d.position).toFixed(1)} positions lower on average than desktop.`);
    if (d.ctr > 0 && m.ctr < d.ctr * 0.6) issues.push(`Mobile click-through (${(m.ctr * 100).toFixed(2)}%) is well below desktop (${(d.ctr * 100).toFixed(2)}%).`);
  }
  return { rows: [...by.entries()].map(([device, r]) => ({ device, clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })), issues };
}

/** Internal site searches (our own Event table): most frequent terms and the ones that returned nothing. */
export function siteSearchSummary(events: { props: unknown }[]) {
  const all = new Map<string, { n: number; empty: number }>();
  for (const e of events) {
    const p = (e.props ?? {}) as { q?: unknown; results?: unknown; noResults?: unknown };
    const q = typeof p.q === "string" ? p.q.trim().toLowerCase().slice(0, 80) : "";
    if (q.length < 2) continue;
    const empty = p.noResults === true || p.results === 0;
    const cur = all.get(q) ?? { n: 0, empty: 0 };
    cur.n++; if (empty) cur.empty++;
    all.set(q, cur);
  }
  const list = [...all.entries()].map(([q, v]) => ({ q, ...v }));
  return { top: [...list].sort((a, b) => b.n - a.n).slice(0, 25), noResults: list.filter((x) => x.empty > 0).sort((a, b) => b.empty - a.empty).slice(0, 25), total: events.length };
}
