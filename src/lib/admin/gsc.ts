/**
 * Google Search Console (server only): token, Search Analytics report, sitemaps list and (re)submission.
 * Credentials: GSC_SERVICE_ACCOUNT_JSON (raw or base64). Falls back to the Render secret file used by the
 * read-only panel (GSC_CREDENTIALS_FILE, default /etc/secrets/google-search-console.json). The key and the
 * access token never leave this module: not logged, not returned, not sent to the browser.
 */
import { readFile } from "node:fs/promises";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { countApi } from "@/lib/usage";
import {
  GscConfigError, buildOpportunities, googleErrorMessage, gscWindows, kpiDeltas, parseServiceAccount, resolveSiteUrl, signJwt,
  type GscRow, type Opportunity, type ServiceAccount, type Totals,
} from "./gsc-core";

const API = "https://www.googleapis.com/webmasters/v3";
const TIMEOUT = 15_000;
const REPORT_TTL = 60 * 60_000;
const ERROR_TTL = 2 * 60_000;
export const GSC_LAST_SUBMIT_KEY = "seo.gsc.sitemaps.last";

class GscError extends Error {}

export function gscSiteUrl(): string {
  return resolveSiteUrl(process.env.GSC_SITE_URL, process.env.GSC_PROPERTY, env.origin);
}

async function loadServiceAccount(): Promise<ServiceAccount | null> {
  const fromEnv = parseServiceAccount(process.env.GSC_SERVICE_ACCOUNT_JSON);
  if (fromEnv) return fromEnv;
  const file = process.env.GSC_CREDENTIALS_FILE?.trim() || "/etc/secrets/google-search-console.json";
  let raw: string;
  try { raw = await readFile(/* turbopackIgnore: true */ file, "utf8"); } catch { return null; }
  return parseServiceAccount(raw);
}

let tokenCache: { value: string; until: number } | null = null;
let tokenFlight: Promise<string> | null = null;

async function fetchToken(sa: ServiceAccount): Promise<string> {
  let assertion: string;
  try { assertion = signJwt(sa, Math.floor(Date.now() / 1000)); } catch { throw new GscError("Signing with the service-account key failed; check private_key."); }
  const res = await fetch(sa.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }), signal: AbortSignal.timeout(TIMEOUT), cache: "no-store", redirect: "error" });
  void countApi("google-search-console-oauth", !res.ok);
  if (!res.ok) throw new GscError(googleErrorMessage(res.status, await res.text().catch(() => "")));
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (typeof j.access_token !== "string") throw new GscError("Google returned no access token.");
  // Refresh ~5 minutes before expiry.
  tokenCache = { value: j.access_token, until: Date.now() + Math.max(60, Math.min(3600, j.expires_in ?? 3600) - 300) * 1000 };
  return j.access_token;
}

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (tokenCache && tokenCache.until > Date.now()) return tokenCache.value;
  tokenFlight ??= fetchToken(sa).finally(() => { tokenFlight = null; });
  return tokenFlight;
}

async function call<T>(sa: ServiceAccount, method: "GET" | "POST" | "PUT", url: string, body?: unknown): Promise<T | null> {
  const token = await accessToken(sa);
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store", redirect: "error" });
  void countApi("google-search-console", !res.ok);
  if (res.status === 401) tokenCache = null;
  if (!res.ok) throw new GscError(googleErrorMessage(res.status, await res.text().catch(() => "")));
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : null;
}

const site = (s: string) => `${API}/sites/${encodeURIComponent(s)}`;
const message = (e: unknown) => (e instanceof GscError || e instanceof GscConfigError ? e.message : e instanceof Error && e.name === "TimeoutError" ? "Google did not answer within 15 seconds." : "Unable to reach Google Search Console.");

async function query(sa: ServiceAccount, siteUrl: string, w: { start: string; end: string }, dimensions: string[], rowLimit: number, dataState: "all" | "final" = "all", exactPage?: string): Promise<GscRow[]> {
  const r = await call<{ rows?: GscRow[] }>(sa, "POST", `${site(siteUrl)}/searchAnalytics/query`, { startDate: w.start, endDate: w.end, dimensions, rowLimit, type: "web", dataState, ...(exactPage && { dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: exactPage }] }] }) });
  return (r?.rows ?? []).filter((x) => [x.clicks, x.impressions, x.ctr, x.position].every(Number.isFinite));
}

export type SitemapInfo = { path: string; lastSubmitted: string | null; lastDownloaded: string | null; isPending: boolean; isIndex: boolean; errors: number; warnings: number; submittedUrls: number | null };
type RawSitemap = { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; isSitemapsIndex?: boolean; errors?: string; warnings?: string; contents?: { submitted?: string }[] };

export type GscReport = {
  siteUrl: string;
  windows: ReturnType<typeof gscWindows>;
  totals: Totals | null;
  prevTotals: Totals | null;
  deltas: ReturnType<typeof kpiDeltas>;
  daily: { date: string; clicks: number; impressions: number }[];
  prevDaily: { date: string; clicks: number; impressions: number }[];
  queries: GscRow[];
  pages: GscRow[];
  opportunities: Opportunity[];
  sitemaps: SitemapInfo[];
  sitemapsError: string | null;
  fetchedAt: string;
};
export type GscResult = { state: "not_configured" } | { state: "error"; message: string; siteUrl: string } | { state: "ok"; report: GscReport };

async function listSitemaps(sa: ServiceAccount, siteUrl: string): Promise<SitemapInfo[]> {
  const r = await call<{ sitemap?: RawSitemap[] }>(sa, "GET", `${site(siteUrl)}/sitemaps`);
  return (r?.sitemap ?? []).map((s) => ({
    path: s.path, lastSubmitted: s.lastSubmitted ?? null, lastDownloaded: s.lastDownloaded ?? null, isPending: !!s.isPending, isIndex: !!s.isSitemapsIndex,
    errors: Number(s.errors ?? 0), warnings: Number(s.warnings ?? 0),
    submittedUrls: s.contents?.length ? s.contents.reduce((a, c) => a + Number(c.submitted ?? 0), 0) : null,
  }));
}

const toTotals = (r: GscRow | undefined): Totals | null => (r ? { clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position } : null);
const daily = (rows: GscRow[]) => rows.map((r) => ({ date: r.keys?.[0] ?? "", clicks: r.clicks, impressions: r.impressions })).sort((a, b) => a.date.localeCompare(b.date));

let reportCache: { key: string; until: number; result: GscResult } | null = null;
let reportFlight: Promise<GscResult> | null = null;

/** The full admin report, cached in memory for one hour (errors for two minutes). Never throws. */
export async function getGscReport(opts: { fresh?: boolean } = {}): Promise<GscResult> {
  const siteUrl = gscSiteUrl();
  if (!opts.fresh && reportCache && reportCache.key === siteUrl && reportCache.until > Date.now()) return reportCache.result;
  reportFlight ??= buildReport(siteUrl).then((result) => {
    reportCache = { key: siteUrl, until: Date.now() + (result.state === "ok" ? REPORT_TTL : ERROR_TTL), result };
    return result;
  }).finally(() => { reportFlight = null; });
  return reportFlight;
}

async function buildReport(siteUrl: string): Promise<GscResult> {
  let sa: ServiceAccount | null;
  try { sa = await loadServiceAccount(); } catch (e) { return { state: "error", message: message(e), siteUrl }; }
  if (!sa) return { state: "not_configured" };
  const w = gscWindows(new Date());
  try {
    const [tot, prevTot, byDate, prevByDate, queries, pagesCur, pagesPrev, queryPage] = await Promise.all([
      query(sa, siteUrl, w.cur, [], 1), query(sa, siteUrl, w.prev, [], 1),
      query(sa, siteUrl, w.cur, ["date"], 100), query(sa, siteUrl, w.prev, ["date"], 100),
      query(sa, siteUrl, w.cur, ["query"], 1000), query(sa, siteUrl, w.cur, ["page"], 1000), query(sa, siteUrl, w.prev, ["page"], 1000),
      query(sa, siteUrl, w.cur, ["query", "page"], 5000),
    ]);
    let sitemaps: SitemapInfo[] = [], sitemapsError: string | null = null;
    try { sitemaps = await listSitemaps(sa, siteUrl); } catch (e) { sitemapsError = message(e); }
    const totals = toTotals(tot[0]), prevTotals = toTotals(prevTot[0]);
    return {
      state: "ok",
      report: {
        siteUrl, windows: w, totals, prevTotals, deltas: kpiDeltas(totals, prevTotals),
        daily: daily(byDate), prevDaily: daily(prevByDate),
        queries: queries.slice(0, 25), pages: pagesCur.slice(0, 25),
        opportunities: buildOpportunities({ totalImpressions: totals?.impressions ?? 0, totalPrevClicks: prevTotals?.clicks ?? 0, queryPage, pagesCur, pagesPrev }),
        sitemaps, sitemapsError, fetchedAt: new Date().toISOString(),
      },
    };
  } catch (e) {
    return { state: "error", message: message(e), siteUrl };
  }
}

export type SubmitRecord = { at: string; trigger: "auto" | "manual"; submitted: string[]; failed: { path: string; error: string }[] };

/** The live index is authoritative. Old registrations can outlive a retired catalogue. */
export function submissionPaths(sections: string[], completed: string[], origin: string) {
  return ["/sitemap.xml", ...new Set(sections.map(n => "/sitemaps/" + n + ".xml"))]
    .filter(p => !completed.includes(p)).map(p => origin + p);
}

/** Daily fallback has a cooldown. Change batches submit only the index and affected sections. */
export async function submitSitemaps(trigger: "auto" | "manual", directory: boolean | string[] = false, completed: string[] = []): Promise<{ skipped: string } | SubmitRecord> {
  const sa = await loadServiceAccount().catch(() => null);
  if (!sa) return { skipped: "Search Console is not configured" };
  if (trigger === "auto" && !Array.isArray(directory)) {
    const last = await lastSubmit();
    if (last && Date.now() - Date.parse(last.at) < 23 * 3600_000) return { skipped: "submitted less than a day ago" };
  }
  const siteUrl = gscSiteUrl();
  // The index alone covers the full inventory on routine and manual refreshes.
  // Change jobs can also name specific sections, including ones retired since enqueue.
  const requested = Array.isArray(directory) ? directory : directory ? ["pages", "tools"] : [];
  const active: string[] = [];
  if (requested.length) {
    const { isSitemapName, sitemapUrls } = await import("../sitemap");
    for (const n of new Set(requested)) {
      if (isSitemapName(n) && !completed.includes("/sitemaps/" + n + ".xml") && (await sitemapUrls(n)).length) active.push(n);
    }
  }
  const targets = submissionPaths(active, completed, env.origin);
  const rec: SubmitRecord = { at: new Date().toISOString(), trigger, submitted: [], failed: [] };
  for (const path of targets) {
    try { await call(sa, "PUT", `${site(siteUrl)}/sitemaps/${encodeURIComponent(path)}`); rec.submitted.push(path); }
    catch (e) { rec.failed.push({ path, error: message(e) }); }
  }
  await db.setting.upsert({ where: { key: GSC_LAST_SUBMIT_KEY }, create: { key: GSC_LAST_SUBMIT_KEY, value: rec }, update: { value: rec } });
  reportCache = null; // sitemap timestamps changed
  return rec;
}

export async function lastSubmit(): Promise<SubmitRecord | null> {
  try {
    const s = await db.setting.findUnique({ where: { key: GSC_LAST_SUBMIT_KEY } });
    const v = s?.value as SubmitRecord | undefined;
    return v && typeof v.at === "string" ? v : null;
  } catch { return null; }
}

// ——— Used by the SEO autopilot (src/lib/seo-autopilot.ts) ———

export type GscClient = { sa: ServiceAccount; siteUrl: string };

/** The configured Search Console client, or null when no service account is available. */
export async function gscClient(): Promise<GscClient | null> {
  const sa = await loadServiceAccount().catch(() => null);
  return sa ? { sa, siteUrl: gscSiteUrl() } : null;
}

export type Inspection = {
  verdict: string | null; coverageState: string | null; indexingState: string | null; robotsTxtState: string | null; pageFetchState: string | null;
  googleCanonical: string | null; userCanonical: string | null; lastCrawlTime: string | null;
};

const s = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 300) : null);

/** Pure: maps a URL Inspection API answer to the fields we store. */
export function parseInspection(body: unknown): Inspection | null {
  const r = (body as { inspectionResult?: { indexStatusResult?: Record<string, unknown> } } | null)?.inspectionResult?.indexStatusResult;
  if (!r || typeof r !== "object") return null;
  return {
    verdict: s(r.verdict), coverageState: s(r.coverageState), indexingState: s(r.indexingState), robotsTxtState: s(r.robotsTxtState), pageFetchState: s(r.pageFetchState),
    googleCanonical: s(r.googleCanonical), userCanonical: s(r.userCanonical), lastCrawlTime: s(r.lastCrawlTime),
  };
}

/** URL Inspection API (Google quota: 2,000 per day and 600 per minute per property). Throws a readable error. */
export async function inspectUrl(c: GscClient, url: string): Promise<Inspection | null> {
  try {
    const r = await call<unknown>(c.sa, "POST", "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { inspectionUrl: url, siteUrl: c.siteUrl, languageCode: "en-US" });
    return parseInspection(r);
  } catch (e) { throw new Error(message(e)); }
}

/** Search Analytics rows for the given dimensions over the last `days` days up to yesterday (preliminary data included). */
export async function searchRows(c: GscClient, dimensions: string[], days = 28, rowLimit = 5000): Promise<GscRow[]> {
  const end = new Date(Date.now() - 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  try { return await query(c.sa, c.siteUrl, { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }, dimensions, rowLimit); }
  catch (e) { throw new Error(message(e)); }
}

/** Sitemaps as Search Console reports them. */
export async function sitemapStatus(c: GscClient): Promise<SitemapInfo[]> {
  try { return await listSitemaps(c.sa, c.siteUrl); } catch (e) { throw new Error(message(e)); }
}

/** Search Analytics rows for an explicit date range (inclusive, YYYY-MM-DD). */
export async function searchRange(c: GscClient, dimensions: string[], start: string, end: string, rowLimit = 5000, dataState: "all" | "final" = "all", exactPage?: string): Promise<GscRow[]> {
  try { return await query(c.sa, c.siteUrl, { start, end }, dimensions, rowLimit, dataState, exactPage); }
  catch (e) { throw new Error(message(e)); }
}
