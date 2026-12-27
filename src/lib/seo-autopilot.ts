import { fieldNotes } from "@/content/field-notes";
import { latestDailySearch } from "./admin/daily-search";
import { misleadingReporting } from "./reporting-copy";
/**
 * SEO autopilot. Three background jobs keep a live picture of how Google sees cs2police.com and turn it into work:
 *
 *  - seo.inspect   Google URL Inspection API for every sitemap URL in rotation (important pages first), under quota.
 *  - seo.audit     Our own live audit of every sitemap URL: HTTP status, noindex, canonical, title, description, H1.
 *  - seo.autopilot Turns both, plus Search Console performance data, into a deduplicated action list. It applies the
 *                  low-risk fixes itself (IndexNow pings for pages Google has not indexed yet, sitemap resubmission when
 *                  Google has not read it recently) and records them. Content and metadata changes are proposals for a
 *                  human: titles are never rewritten automatically.
 *
 * Nothing here can make Google index a page; it finds what blocks indexing and ranking and keeps the signals clean.
 */
import { db } from "./db";
import { getSetting } from "./settings";
import { env } from "./env";
import { providerFetch } from "./usage";
import { aiAvailable, aiComplete } from "./ai";
import { sitemapChildren, sitemapUrls } from "./sitemap";
import { gscClient, inspectUrl, searchRows, sitemapStatus, submitSitemaps, type GscClient } from "./admin/gsc";
import { expectedCtr, type GscRow } from "./admin/gsc-core";
import { Prisma, type SeoAction, type SeoUrlStatus } from "@prisma/client";

/** Pages that matter most to the business: re-inspected daily and treated as high priority when not indexed. */
export const IMPORTANT_PATHS = [
  ...Object.keys(fieldNotes).filter(path => path !== "/cs2-report-bot"),
  "/", "/report-now", "/cs2-cheat-checker", "/chrome-extension", "/giveaway", "/steam-profile-checker", "/vac-ban-checker", "/tools", "/cs2-report-bot",
  "/guides/how-to-report-a-cheater-in-cs2", "/esports", "/training", "/match-prep",
];

const DAY = 86_400_000;
const LAST_RUN_KEY = "seo.autopilot.last";

// ——————————————————————————— URL list ———————————————————————————

const pathOf = (url: string) => { try { return new URL(url).pathname || "/"; } catch { return url; } };

/** Syncs SeoUrlStatus with every URL our sitemaps list. URLs that left the sitemaps are kept but marked. */
export async function syncUrls(): Promise<{ total: number; added: number; removed: number }> {
  const urls = new Set<string>();
  for (const name of await sitemapChildren()) for (const u of await sitemapUrls(name)) urls.add(u.loc);
  const existing = await db.seoUrlStatus.findMany({ select: { url: true, inSitemap: true } });
  const known = new Set(existing.map((e) => e.url));
  const important = new Set(IMPORTANT_PATHS.map((p) => `${env.origin}${p === "/" ? "/" : p}`));
  const fresh = [...urls].filter((u) => !known.has(u));
  if (fresh.length) await db.seoUrlStatus.createMany({ data: fresh.map((url) => ({ url, path: pathOf(url), important: important.has(url) || important.has(url.replace(/\/$/, "")) })), skipDuplicates: true });
  const gone = existing.filter((e) => e.inSitemap && !urls.has(e.url)).map((e) => e.url);
  if (gone.length) await db.seoUrlStatus.updateMany({ where: { url: { in: gone } }, data: { inSitemap: false } });
  const back = existing.filter((e) => !e.inSitemap && urls.has(e.url)).map((e) => e.url);
  if (back.length) await db.seoUrlStatus.updateMany({ where: { url: { in: back } }, data: { inSitemap: true } });
  await db.seoUrlStatus.updateMany({ where: { url: { in: [...important] } }, data: { important: true } });
  return { total: urls.size, added: fresh.length, removed: gone.length };
}

// ——————————————————————————— Inspection ———————————————————————————

type Pickable = Pick<SeoUrlStatus, "url" | "important" | "verdict" | "inspectedAt" | "inSitemap">;

/**
 * Pure: which URLs to inspect next. Order: important pages not checked today, never-inspected URLs, not-indexed URLs
 * older than 2 days, indexed URLs older than 14 days. Oldest first inside each tier.
 */
export function pickForInspection(rows: Pickable[], now: number, n: number): string[] {
  const age = (r: Pickable) => (r.inspectedAt ? now - r.inspectedAt.getTime() : Infinity);
  const tier = (r: Pickable): number | null => {
    if (!r.inSitemap) return null;
    if (r.important && age(r) > DAY - 3600_000) return 0;
    if (!r.inspectedAt) return 1;
    if (r.verdict !== "PASS" && age(r) > 2 * DAY) return 2;
    if (age(r) > 14 * DAY) return 3;
    return null;
  };
  return rows
    .map((r) => ({ r, t: tier(r) }))
    .filter((x): x is { r: Pickable; t: number } => x.t !== null)
    .sort((a, b) => a.t - b.t || age(b.r) - age(a.r) || a.r.url.localeCompare(b.r.url))
    .slice(0, n)
    .map((x) => x.r.url);
}

export async function runInspection(opts: { limit?: number; delayMs?: number; release?: boolean; targets?: string[] } = {}): Promise<Record<string, unknown>> {
  const c = await gscClient();
  if (!c) return { skipped: "Search Console is not configured" };
  await syncUrls();
  const rows = await db.seoUrlStatus.findMany({ select: { url: true, important: true, verdict: true, inspectedAt: true, inSitemap: true } });
  const pick = opts.targets
    ? rows.filter(r => r.inSitemap && opts.targets?.includes(r.url)).map(r => r.url)
    : opts.release
    ? rows.filter((r) => r.inSitemap && (r.url === env.origin + "/" || r.url === env.origin + "/tools" || (!r.inspectedAt && ["/cs2-cheat-checker","/report-now","/giveaway","/chrome-extension","/cs2-report-bot","/guides/nvidia-reflex-and-amd-anti-lag-in-cs2"].includes(pathOf(r.url))))).map((r) => r.url)
    : pickForInspection(rows, Date.now(), opts.limit ?? 30);
  const out = { inspected: 0, indexed: 0, notIndexed: 0, errors: 0, stopped: "" };
  for (const url of pick) {
    try {
      const r = await inspectUrl(c, url);
      if (opts.release || (!opts.targets && IMPORTANT_PATHS.includes(pathOf(url)))) console.info("Search discovery inspection", JSON.stringify({
        path: pathOf(url), verdict: r?.verdict, lastCrawl: r?.lastCrawlTime, fetch: r?.pageFetchState,
        coverage: r?.coverageState, robots: r?.robotsTxtState, indexing: r?.indexingState,
        canonicalMatches: r?.googleCanonical ? r.googleCanonical === url : null,
      }));
      out.inspected++;
      if (r?.verdict === "PASS") out.indexed++; else out.notIndexed++;
      await db.seoUrlStatus.update({
        where: { url },
        data: {
          verdict: r?.verdict ?? null, coverageState: r?.coverageState ?? null, indexingState: r?.indexingState ?? null, robotsTxtState: r?.robotsTxtState ?? null,
          pageFetchState: r?.pageFetchState ?? null, googleCanonical: r?.googleCanonical ?? null, userCanonical: r?.userCanonical ?? null,
          lastCrawlAt: r?.lastCrawlTime ? new Date(r.lastCrawlTime) : null, inspectedAt: new Date(), inspectError: null,
        },
      });
    } catch (e) {
      out.errors++;
      const msg = e instanceof Error ? e.message : "failed";
      await db.seoUrlStatus.update({ where: { url }, data: { inspectError: msg.slice(0, 300), inspectedAt: new Date() } });
      if (/quota|rate|429|permission|403/i.test(msg)) { out.stopped = msg.slice(0, 200); break; }
    }
    if (opts.delayMs !== 0) await new Promise((r) => setTimeout(r, opts.delayMs ?? 400));
  }
  if (opts.release) {
    const status = await db.seoUrlStatus.findMany({ where: { inSitemap: true }, select: {
      path: true, inspectedAt: true, inspectError: true, verdict: true, coverageState: true, auditedAt: true, noindex: true,
    } });
    const totals = new Map<string, Record<string,number>>();
    for (const row of status) {
      const section = row.path.match(/^\/(skins|news|lineups|guides|commands|esports)\//)?.[1]
        ?? (/^\/[a-z]{2}\//.test(row.path) ? "languages" : "other");
      const counts = totals.get(section) ?? { total: 0, indexed: 0, discovered: 0, crawled: 0, other: 0, unknown: 0, audited: 0, noindex: 0 };
      counts.total++;
      if (!row.inspectedAt || row.inspectError || !row.verdict) counts.unknown++;
      else if (row.verdict === "PASS") counts.indexed++;
      else if (row.coverageState?.startsWith("Discovered")) counts.discovered++;
      else if (row.coverageState?.startsWith("Crawled")) counts.crawled++;
      else counts.other++;
      if (row.auditedAt && row.noindex !== null) { counts.audited++; if (row.noindex) counts.noindex++; }
      totals.set(section, counts);
    }
    console.info("Search coverage snapshot", JSON.stringify(Object.fromEntries(totals)));
  }
  return out;
}

// ——————————————————————————— Live audit ———————————————————————————

export type PageAudit = { title: string | null; description: string | null; h1Count: number; noindex: boolean; canonical: string | null; links: string[] };

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1] ?? tag.match(new RegExp(`${name}\\s*=\\s*'([^']*)'`, "i"))?.[1] ?? null;

/** Pure: reads the SEO-relevant parts of an HTML document. */
/** Pure: internal paths linked from the page's <main> element (navigation and footer excluded), deduplicated. */
export function mainLinks(html: string, origin = env.origin): string[] {
  const start = html.search(/<main[\s>]/i);
  if (start < 0) return [];
  const end = html.indexOf("</main>", start);
  const body = html.slice(start, end < 0 ? undefined : end);
  const out = new Set<string>();
  for (const m of body.matchAll(/<a\b[^>]*\bhref="([^"#?]*)[^"]*"/gi)) {
    let h = m[1];
    if (h.startsWith(origin)) h = h.slice(origin.length) || "/";
    if (!h.startsWith("/") || h.startsWith("//") || h.startsWith("/api/") || h.startsWith("/_next/")) continue;
    out.add(h.length > 1 ? h.replace(/\/$/, "") : h);
  }
  return [...out].slice(0, 300);
}

export function auditHtml(html: string): PageAudit {
  const head = html.slice(0, 200_000);
  const title = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  let description: string | null = null, canonical: string | null = null, noindex = false;
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = (attr(tag, "name") ?? "").toLowerCase();
    if (name === "description") description = attr(tag, "content");
    if ((name === "robots" || name === "googlebot") && /\b(noindex|none)\b/i.test(attr(tag, "content") ?? "")) noindex = true;
  }
  for (const tag of head.match(/<link\b[^>]*>/gi) ?? []) if ((attr(tag, "rel") ?? "").toLowerCase() === "canonical") canonical = attr(tag, "href");
  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
  return { title: title ? decode(title) : null, description: description ? decode(description) : null, h1Count, noindex, canonical, links: mainLinks(html) };
}

export async function runAudit(opts: { limit?: number; concurrency?: number; maxAgeMs?: number; targets?: string[] } = {}): Promise<Record<string, unknown>> {
  await syncUrls();
  const cutoff = new Date(Date.now() - (opts.maxAgeMs ?? 12 * 3600_000));
  const due = await db.seoUrlStatus.findMany({ where: { inSitemap: true, ...(opts.targets ? { url: { in: opts.targets } } : { OR: [{ auditedAt: null }, { auditedAt: { lt: cutoff } }] }) }, orderBy: [{ important: "desc" }, { auditedAt: { sort: "asc", nulls: "first" } }], take: opts.limit ?? 600, select: { url: true, path: true } });
  const out = { audited: 0, failed: 0, issues: 0 };
  const queue = [...due];
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      // Fetch through our own origin so the audit sees exactly what crawlers see.
      const target = `${env.origin}${row.path}`;
      let status = 0; let a: PageAudit | null = null;
      try {
        const res = await fetch(target, { redirect: "manual", headers: { "User-Agent": "CS2PoliceSEOAudit/1.0 (+https://cs2police.com)" }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
        status = res.status;
        if (res.ok) {
          a = auditHtml(await res.text());
          if (/noindex/i.test(res.headers.get("x-robots-tag") ?? "")) a.noindex = true;
        }
      } catch { out.failed++; }
      if (!a || status !== 200 || a.noindex || !a.title || !a.description || a.h1Count !== 1 || a.canonical?.replace(/\/$/, "") !== target.replace(/\/$/, "")) out.issues++;
      await db.seoUrlStatus.update({ where: { url: row.url }, data: { httpStatus: status || null, title: a?.title?.slice(0, 300) ?? null, description: a?.description?.slice(0, 500) ?? null, h1Count: a?.h1Count ?? null, noindex: a?.noindex ?? null, canonical: a?.canonical?.slice(0, 500) ?? null, ...(a ? { links: a.links } : {}), auditedAt: new Date() } });
      out.audited++;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 3, 6)) }, worker));
  return out;
}

// ——————————————————————————— Actions ———————————————————————————

export type Severity = "high" | "medium" | "low";
export type DesiredAction = { key: string; kind: string; severity: Severity; path: string; title: string; detail: string; data?: Record<string, unknown> };
export type PageRow = { path: string; clicks: number; impressions: number; ctr: number; position: number };
export type QueryPageRow = PageRow & { query: string };

const NOT_INDEXED_UNKNOWN = /unknown to google|discovered/i;
const CRAWLED_NOT_INDEXED = /crawled - currently not indexed/i;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const STOP = new Set(["the", "a", "an", "and", "or", "of", "in", "on", "for", "to", "how", "is", "what", "with", "cs2", "cs", "2", "go", "csgo"]);
const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t));

/** Pure: every action the current data calls for. Keys are stable, so re-running never duplicates. */
export function buildActions(rows: Omit<SeoUrlStatus, "links">[], pages: PageRow[], queries: QueryPageRow[], origin: string): DesiredAction[] {
  const out: DesiredAction[] = [];
  const live = rows.filter((r) => r.inSitemap);
  for (const r of live) {
    const p = r.path;
    if (r.httpStatus !== null && r.httpStatus !== 200) {
      out.push({ key: `http:${p}`, kind: "broken_url", severity: "high", path: p, title: `Sitemap URL answers HTTP ${r.httpStatus}`, detail: r.httpStatus >= 300 && r.httpStatus < 400 ? "A sitemap must list final URLs. Replace it with the redirect target or remove it from the sitemap." : "Fix the page or remove it from the sitemap; crawlers waste budget on it and it cannot rank." });
      continue;
    }
    if (r.noindex) out.push({ key: `noindex:${p}`, kind: "noindex_in_sitemap", severity: "high", path: p, title: "Sitemap lists a noindex page", detail: "Either the page should be indexed (remove noindex) or it should leave the sitemap. Mixed signals slow indexing." });
    const want = `${origin}${p === "/" ? "/" : p}`;
    if (r.canonical && r.canonical.replace(/\/$/, "") !== want.replace(/\/$/, "")) out.push({ key: `canonical:${p}`, kind: "canonical_mismatch", severity: "high", path: p, title: "Canonical tag points elsewhere", detail: `The page declares ${r.canonical} as canonical but the sitemap lists ${want}. List the canonical URL only.` });
    if (r.googleCanonical && r.userCanonical && r.googleCanonical !== r.userCanonical) out.push({ key: `gcanon:${p}`, kind: "google_canonical", severity: "high", path: p, title: "Google chose a different canonical", detail: `Google treats ${r.googleCanonical} as the canonical instead of ${r.userCanonical}. Usually duplicate or near-duplicate content: make this page clearly distinct or consolidate.` });
    if (r.robotsTxtState === "DISALLOWED") out.push({ key: `robots:${p}`, kind: "robots_blocked", severity: "high", path: p, title: "Blocked by robots.txt", detail: "Google cannot crawl this sitemap URL. Allow it in robots.txt or remove it from the sitemap." });
    if (r.pageFetchState && !["SUCCESSFUL", "PAGE_FETCH_STATE_UNSPECIFIED"].includes(r.pageFetchState)) out.push({ key: `fetch:${p}`, kind: "google_fetch_error", severity: "high", path: p, title: `Google could not fetch the page (${r.pageFetchState})`, detail: "Check the server response for Googlebot (status, timeouts, soft 404)." });
    if (r.verdict && r.verdict !== "PASS" && r.coverageState) {
      if (CRAWLED_NOT_INDEXED.test(r.coverageState)) out.push({ key: `crawled:${p}`, kind: "crawled_not_indexed", severity: r.important ? "high" : "medium", path: p, title: "Crawled but not indexed", detail: "Google read the page and decided not to index it yet. Add unique, useful content (examples, data, FAQs), strengthen internal links from indexed pages, and make sure it is not a near-duplicate." });
      else if (NOT_INDEXED_UNKNOWN.test(r.coverageState)) out.push({ key: `undiscovered:${p}`, kind: "not_discovered", severity: r.important ? "high" : "low", path: p, title: r.important ? "Key page not yet indexed by Google" : "Not yet indexed by Google", detail: `Google reports: “${r.coverageState}”. The autopilot pings IndexNow (Bing, Yandex) and keeps the sitemap fresh; for Google, link to it from indexed pages${r.important ? " and request indexing once in Search Console (URL Inspection → Request indexing)" : ""}.` });
    }
    if (r.title !== null) {
      if (r.title.length > 65) out.push({ key: `title-long:${p}`, kind: "title_length", severity: "low", path: p, title: `Title is ${r.title.length} characters`, detail: `Google usually cuts titles around 60 characters. Current: “${r.title}”.` });
      else if (r.title.length < 20) out.push({ key: `title-short:${p}`, kind: "title_length", severity: "medium", path: p, title: `Title is only ${r.title.length} characters`, detail: `Use the page's main search intent in a 30–60 character title. Current: “${r.title}”.` });
    } else if (r.auditedAt && r.httpStatus === 200) out.push({ key: `title-missing:${p}`, kind: "title_missing", severity: "high", path: p, title: "Page has no <title>", detail: "Every indexable page needs a unique title." });
    if (r.description !== null) {
      if (r.description.length > 170) out.push({ key: `desc-long:${p}`, kind: "description_length", severity: "low", path: p, title: `Meta description is ${r.description.length} characters`, detail: "Snippets are usually cut around 155–160 characters; put the key point first." });
      else if (r.description.length < 70) out.push({ key: `desc-short:${p}`, kind: "description_length", severity: "low", path: p, title: `Meta description is only ${r.description.length} characters`, detail: "A 120–160 character description that answers the searcher's question earns more clicks." });
    } else if (r.auditedAt && r.httpStatus === 200) out.push({ key: `desc-missing:${p}`, kind: "description_missing", severity: "medium", path: p, title: "Page has no meta description", detail: "Google will improvise a snippet; write one." });
    if (r.h1Count !== null && r.h1Count !== 1 && r.httpStatus === 200) out.push({ key: `h1:${p}`, kind: "h1_count", severity: "medium", path: p, title: r.h1Count === 0 ? "Page has no H1" : `Page has ${r.h1Count} H1 headings`, detail: "Use exactly one H1 that states what the page is." });
  }
  // Duplicates across pages.
  const dup = (field: "title" | "description", kind: string, sev: Severity) => {
    const by = new Map<string, string[]>();
    for (const r of live) {
      const value = r[field];
      if (!value || r.httpStatus !== 200 || r.noindex) continue;
      const paths = by.get(value);
      if (paths) paths.push(r.path);
      else by.set(value, [r.path]);
    }
    for (const [value, paths] of by) {
      if (paths.length < 2) continue;
      const sample = paths.slice(0, 11);
      for (const path of paths) {
        const others = sample.filter((p) => p !== path).slice(0, 10);
        out.push({ key: `dup-${field}:${path}`, kind, severity: sev, path, title: `Same ${field} as ${paths.length - 1} other page(s)`,
          detail: `“${value.slice(0, 120)}” is also used on ${others.slice(0, 3).join(", ")}. Each page needs its own.`, data: { others } });
      }
    }
  };
  dup("title", "duplicate_title", "medium");
  dup("description", "duplicate_description", "low");

  // Performance: low CTR for the position.
  const titleOf = new Map(rows.map((r) => [r.path, r.title ?? ""]));
  for (const pg of pages) {
    if (pg.impressions >= 100 && pg.position <= 15 && pg.ctr < expectedCtr(pg.position) * 0.5) {
      const top = queries.filter((q) => q.path === pg.path).sort((a, b) => b.impressions - a.impressions).slice(0, 5).map((q) => q.query);
      out.push({ key: `lowctr:${pg.path}`, kind: "low_ctr", severity: "medium", path: pg.path, title: `CTR ${pct(pg.ctr)} at position ${pg.position.toFixed(1)} (typical ≈ ${pct(expectedCtr(pg.position))})`, detail: `${pg.impressions} impressions in 28 days but few clicks. Rewrite the title and description around what people search${top.length ? `: ${top.join(", ")}` : ""}.`, data: { impressions: pg.impressions, clicks: pg.clicks, ctr: pg.ctr, position: pg.position, queries: top, currentTitle: titleOf.get(pg.path) ?? null } });
    }
  }
  // Performance: striking distance (positions 8–20) and top queries missing from the title.
  const seenStrike = new Set<string>();
  for (const q of [...queries].sort((a, b) => b.impressions - a.impressions)) {
    if (q.position >= 8 && q.position <= 20 && q.impressions >= 10 && !seenStrike.has(q.path)) {
      seenStrike.add(q.path);
      out.push({ key: `strike:${q.path}`, kind: "striking_distance", severity: "medium", path: q.path, title: `“${q.query}” ranks ${q.position.toFixed(1)}: close to page one`, detail: `${q.impressions} impressions. Answer this query directly on the page (a section, an example, an FAQ) and link to the page from related indexed pages with descriptive anchor text.`, data: { query: q.query, impressions: q.impressions, position: q.position } });
    }
  }
  const topByPage = new Map<string, QueryPageRow>();
  for (const q of queries) { const cur = topByPage.get(q.path); if (!cur || q.impressions > cur.impressions) topByPage.set(q.path, q); }
  for (const [p, q] of topByPage) {
    const t = titleOf.get(p);
    if (!t || q.impressions < 20) continue;
    const want = tokens(q.query), have = new Set(tokens(t));
    const missing = want.filter((w) => !have.has(w));
    if (want.length && missing.length / want.length > 0.5) out.push({ key: `qtitle:${p}`, kind: "query_not_in_title", severity: "low", path: p, title: `Top query “${q.query}” is not reflected in the title`, detail: `Missing words: ${missing.join(", ")}. If the page answers this query, say so in the title and H1.`, data: { query: q.query, impressions: q.impressions, currentTitle: t } });
  }
  return out;
}

// ——————————————————————————— AI proposals (never auto-applied) ———————————————————————————

const BANNED = /guarantee|100%|instant ban|ban (?:them|anyone)|get (?:them|cheaters) banned|official valve/i;

/** Pure: accepts an AI title/description proposal only if it is the right length and makes no forbidden claim. */
export function vetProposal(p: { title?: unknown; description?: unknown }): { title: string; description: string } | null {
  if (misleadingReporting.test(String(p.title) + " " + String(p.description))) return null;
  const title = typeof p.title === "string" ? p.title.trim() : "";
  const description = typeof p.description === "string" ? p.description.trim() : "";
  if (title.length < 25 || title.length > 62 || description.length < 90 || description.length > 160) return null;
  if (BANNED.test(title) || BANNED.test(description)) return null;
  return { title, description };
}

async function propose(a: DesiredAction): Promise<{ title: string; description: string } | null> {
  const d = a.data ?? {};
  const system = "You write search titles and meta descriptions for CS2Police.com, a free, independent Counter-Strike 2 companion site (report preparation, Steam profile and VAC ban checks, tools, guides). Users submit their own reports. Enhanced Report adds a downloadable case summary and public ban monitoring. Never offer filings, volume boosts or causal ban claims. Rules: describe only what the page offers; no promises of bans or outcomes; no claims of Valve affiliation; no clickbait; natural language. Answer with JSON only: {\"title\": \"25-60 chars\", \"description\": \"110-155 chars\"}.";
  const user = JSON.stringify({ page: a.path, currentTitle: d.currentTitle ?? null, searchQueries: d.queries ?? (d.query ? [d.query] : []), problem: a.title });
  try {
    const text = await aiComplete(system, user, 300);
    const m = text.match(/\{[\s\S]*\}/);
    return m ? vetProposal(JSON.parse(m[0])) : null;
  } catch { return null; }
}

// ——————————————————————————— The run ———————————————————————————

async function indexNow(urls: string[]): Promise<number> {
  const key = env.indexNowKey;
  if (!key || !urls.length) return 0;
  const res = await providerFetch("indexnow", "https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: new URL(env.origin).host, key, keyLocation: `${env.origin}/indexnow-key.txt`, urlList: urls }) }, { retries: 1 });
  if (res.status >= 400) throw new Error(`IndexNow HTTP ${res.status}`);
  return urls.length;
}

export type AutopilotRun = {
  at: string; urls: number; actionsOpen: number; opened: number; resolved: number; proposals: number; indexNow: number; sitemapResubmitted: boolean;
  gsc: "ok" | "not_configured" | "error"; gscError?: string; automatic: string[];
};

export async function runAutopilot(opts: { maxProposals?: number } = {}): Promise<AutopilotRun> {
  const automatic: string[] = [];
  await syncUrls();
  const c: GscClient | null = await gscClient();
  let pages: PageRow[] = [], queries: QueryPageRow[] = [], gsc: AutopilotRun["gsc"] = c ? "ok" : "not_configured", gscError: string | undefined;
  let sitemapResubmitted = false;
  if (c) {
    try {
      const toPath = (u: string) => pathOf(u);
      const pr: GscRow[] = await searchRows(c, ["page"], 28, 2000);
      pages = pr.filter((r) => r.keys?.length).map((r) => ({ path: toPath(r.keys![0]), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
      const qr: GscRow[] = await searchRows(c, ["query", "page"], 28, 5000);
      queries = qr.filter((r) => (r.keys?.length ?? 0) >= 2).map((r) => ({ query: r.keys![0], path: toPath(r.keys![1]), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
      const maps = await sitemapStatus(c);
      const ours = maps.find((m) => m.path === `${env.origin}/sitemap.xml`);
      const stale = !ours || !ours.lastDownloaded || Date.now() - Date.parse(ours.lastDownloaded) > 3 * DAY || ours.errors > 0;
      if (stale) {
        const r = await submitSitemaps("auto");
        if (!("skipped" in r) && r.submitted.length) { sitemapResubmitted = true; automatic.push(`Resubmitted ${r.submitted.length} sitemap(s) to Google (${!ours ? "not registered" : ours.errors ? `${ours.errors} error(s)` : "not read for 3+ days"})`); }
      }
    } catch (e) { gsc = "error"; gscError = e instanceof Error ? e.message.slice(0, 200) : "failed"; }
  }

  const rows = await db.seoUrlStatus.findMany({ omit: { links: true } });
  const desired = buildActions(rows, pages, queries, env.origin);
  const comparison = (await latestDailySearch())?.comparison;
  if (comparison?.alerts.length) {
    const { current, previous } = comparison;
    desired.unshift({
      key: "search:visibility", kind: "visibility_drop", severity: "high", path: "/",
      title: comparison.alerts.join(" · "),
      detail: `Finalized Google data for ${current.start} to ${current.end} shows ${current.impressions} impressions and ${current.clicks} clicks. The same weekdays a week earlier had ${previous.impressions} impressions and ${previous.clicks} clicks. Check queries, indexing and crawl errors before editing pages.`,
    });
  }
  const now = new Date();
  const existing = await db.seoAction.findMany({ where: { auto: false }, select: { id: true, key: true, status: true, data: true, resolvedAt: true } });
  const byKey = new Map(existing.map((a) => [a.key, a]));
  let opened = 0, resolved = 0, proposals = 0;
  const maxProposals = opts.maxProposals ?? 5;
  for (const a of desired) {
    const prev = byKey.get(a.key);
    if (!prev) {
      let data = a.data as Prisma.InputJsonValue | undefined;
      if ((a.kind === "low_ctr" || a.kind === "query_not_in_title") && proposals < maxProposals && aiAvailable()) {
        const s = await propose(a);
        if (s) { proposals++; data = { ...(a.data ?? {}), suggestion: s } as Prisma.InputJsonValue; }
      }
      await db.seoAction.create({ data: { key: a.key, kind: a.kind, severity: a.severity, path: a.path, title: a.title, detail: a.detail, ...(data ? { data } : {}) } });
      opened++;
    } else if (prev.status === "OPEN") {
      await db.seoAction.update({ where: { id: prev.id }, data: { severity: a.severity, title: a.title, detail: a.detail, ...(a.data ? { data: { ...((prev.data as object) ?? {}), ...a.data } as Prisma.InputJsonValue } : {}) } });
    } else if (prev.status === "RESOLVED" || (prev.status === "DONE" && prev.resolvedAt && now.getTime() - prev.resolvedAt.getTime() > 14 * DAY)) {
      // The problem came back (or a fix marked done did not hold after two weeks): reopen it.
      await db.seoAction.update({ where: { id: prev.id }, data: { status: "OPEN", resolvedAt: null, severity: a.severity, title: a.title, detail: a.detail } });
      opened++;
    }
  }
  const want = new Set(desired.map((d) => d.key));
  for (const a of existing) if (a.status === "OPEN" && !want.has(a.key)) { await db.seoAction.update({ where: { id: a.id }, data: { status: "RESOLVED", resolvedAt: now } }); resolved++; }

  // Automatic, low-risk: IndexNow for sitemap pages Google has not indexed, at most once a week per URL.
  let pinged = 0;
  const notIndexed = rows.filter((r) => r.inSitemap && r.verdict && r.verdict !== "PASS" && !r.noindex && (r.httpStatus === null || r.httpStatus === 200) && (!r.indexNowAt || now.getTime() - r.indexNowAt.getTime() > 7 * DAY)).slice(0, 200);
  if (notIndexed.length) {
    try {
      pinged = await indexNow(notIndexed.map((r) => r.url));
      if (pinged) {
        await db.seoUrlStatus.updateMany({ where: { url: { in: notIndexed.map((r) => r.url) } }, data: { indexNowAt: now } });
        automatic.push(`Sent ${pinged} not-yet-indexed URL(s) to IndexNow (Bing, Yandex and partners)`);
        await db.seoAction.upsert({ where: { key: `auto-indexnow:${now.toISOString().slice(0, 10)}` }, create: { key: `auto-indexnow:${now.toISOString().slice(0, 10)}`, kind: "auto_indexnow", severity: "low", path: "/", title: `IndexNow: submitted ${pinged} URL(s)`, detail: notIndexed.slice(0, 20).map((r) => r.path).join(", ") + (notIndexed.length > 20 ? " …" : ""), status: "AUTO_DONE", auto: true, resolvedAt: now }, update: { title: `IndexNow: submitted ${pinged} URL(s)`, resolvedAt: now } });
      }
    } catch (e) { automatic.push(`IndexNow failed: ${e instanceof Error ? e.message : "error"}`); }
  }
  if (sitemapResubmitted) await db.seoAction.upsert({ where: { key: `auto-sitemap:${now.toISOString().slice(0, 10)}` }, create: { key: `auto-sitemap:${now.toISOString().slice(0, 10)}`, kind: "auto_sitemap", severity: "low", path: "/sitemap.xml", title: "Sitemaps resubmitted to Google", detail: automatic.find((x) => x.startsWith("Resubmitted")) ?? "", status: "AUTO_DONE", auto: true, resolvedAt: now }, update: { resolvedAt: now } });

  // Reviewed title changes: confirm on the live page, evaluate after 28 days, roll back clear regressions,
  // and (only if the owner turned it on) apply vetted suggestions automatically.
  try {
    const { reconcileOverrides } = await import("./seo-overrides");
    const [autoApply, perWeek] = await Promise.all([getSetting("seo.auto_apply"), getSetting("seo.auto_apply_per_week")]);
    automatic.push(...(await reconcileOverrides({ autoApply: autoApply && gsc === "ok", perWeek, pages: gsc === "ok" ? pages : [] })));
  } catch (e) { automatic.push(`Title-change review failed: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`); }

  const run: AutopilotRun = {
    at: now.toISOString(), urls: rows.filter((r) => r.inSitemap).length, actionsOpen: await db.seoAction.count({ where: { status: "OPEN" } }),
    opened, resolved, proposals, indexNow: pinged, sitemapResubmitted, gsc, ...(gscError ? { gscError } : {}), automatic,
  };
  await db.setting.upsert({ where: { key: LAST_RUN_KEY }, create: { key: LAST_RUN_KEY, value: run as unknown as Prisma.InputJsonValue }, update: { value: run as unknown as Prisma.InputJsonValue } });
  return run;
}

// ——————————————————————————— Admin overview ———————————————————————————

export const SEO_PAGE_SIZE = 25;

export type OverviewFilter = { status?: string; sev?: string; kind?: string; cov?: string; page?: string; covPage?: string };

function pageOf(value: string | undefined, total: number) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, Math.max(1, Math.ceil(total / SEO_PAGE_SIZE))) : 1;
}

export async function autopilotOverview(filter: OverviewFilter = {}) {
  const [groups, actionGroups, important, autos, last] = await Promise.all([
    db.seoUrlStatus.groupBy({
      by: ["important", "verdict", "coverageState"], where: { inSitemap: true }, _count: { _all: true, auditedAt: true },
    }),
    db.seoAction.groupBy({ by: ["auto", "status", "severity", "kind"], _count: { _all: true } }),
    db.seoUrlStatus.findMany({ where: { important: true, inSitemap: true }, orderBy: { path: "asc" },
      select: { url: true, path: true, verdict: true, coverageState: true } }),
    db.seoAction.findMany({ where: { auto: true }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], take: 15,
      select: { id: true, title: true, resolvedAt: true, updatedAt: true } }),
    db.setting.findUnique({ where: { key: LAST_RUN_KEY } }),
  ]);
  const stats = { urls: 0, inspected: 0, indexed: 0, notIndexed: 0, audited: 0, important: 0, importantIndexed: 0, open: 0, high: 0 };
  const buckets = new Map<string, number>();
  for (const group of groups) {
    const n = group._count._all;
    stats.urls += n;
    stats.audited += group._count.auditedAt;
    if (group.important) stats.important += n;
    if (!group.verdict) continue;
    stats.inspected += n;
    if (group.verdict === "PASS") {
      stats.indexed += n;
      if (group.important) stats.importantIndexed += n;
    } else stats.notIndexed += n;
    const label = group.coverageState ?? group.verdict;
    buckets.set(label, (buckets.get(label) ?? 0) + n);
  }

  const status = filter.status ?? "OPEN";
  const openKinds = new Set<string>();
  let actionTotal = 0;
  for (const group of actionGroups) {
    if (group.status === "OPEN") {
      stats.open += group._count._all;
      if (group.severity === "high") stats.high += group._count._all;
      if (!group.auto) openKinds.add(group.kind);
    }
    if (!group.auto && (status === "ALL" || group.status === status) && (!filter.sev || group.severity === filter.sev) && (!filter.kind || group.kind === filter.kind)) actionTotal += group._count._all;
  }
  const page = pageOf(filter.page, actionTotal);
  const coverageTotal = buckets.get(filter.cov ?? "") ?? 0;
  const covPage = pageOf(filter.covPage, coverageTotal);
  const [actions, covRows] = await Promise.all([
    db.$queryRaw<SeoAction[]>`
      SELECT * FROM "SeoAction" WHERE NOT "auto"
        ${status === "ALL" ? Prisma.empty : Prisma.sql`AND "status" = ${status}`}
        ${filter.sev ? Prisma.sql`AND "severity" = ${filter.sev}` : Prisma.empty}
        ${filter.kind ? Prisma.sql`AND "kind" = ${filter.kind}` : Prisma.empty}
      ORDER BY CASE "severity" WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END, "path", "id"
      LIMIT ${SEO_PAGE_SIZE} OFFSET ${(page - 1) * SEO_PAGE_SIZE}`,
    filter.cov && coverageTotal ? db.seoUrlStatus.findMany({
      where: { inSitemap: true, verdict: { not: null }, OR: [{ coverageState: filter.cov }, { coverageState: null, verdict: filter.cov }] },
      orderBy: [{ important: "desc" }, { path: "asc" }, { url: "asc" }], skip: (covPage - 1) * SEO_PAGE_SIZE, take: SEO_PAGE_SIZE,
      select: { url: true, path: true, lastCrawlAt: true, inspectedAt: true, httpStatus: true, title: true },
    }) : [],
  ]);
  return { actions, autos, important, covRows, stats, page, actionTotal, covPage, coverageTotal, kinds: [...openKinds].sort(),
    coverage: [...buckets.entries()].sort((a, b) => b[1] - a[1]), last: (last?.value ?? null) as AutopilotRun | null };
}
