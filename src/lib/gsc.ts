import { createHash, createSign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { flag } from "./settings";
import { providerFetch } from "./usage";

/**
 * Google Search Console — read-only Search Analytics via a service account.
 * Auth: an RS256-signed JWT (node:crypto, no SDK) exchanged for an access token, cached in memory until shortly
 * before it expires. Responses are cached in PostgreSQL (GscCache) for 6 hours and every admin page view has a hard
 * budget of live API calls. Nothing here changes anything in Search Console, and none of it influences rankings.
 */

export const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GSC_TOKEN_URI = "https://oauth2.googleapis.com/token";
export const GSC_SECRET_FILE = "/etc/secrets/google-search-console.json";
const API = "https://www.googleapis.com/webmasters/v3";
export const GSC_CACHE_MS = 6 * 3600_000;
/** Live Search Analytics calls allowed per admin page view (the token exchange is not counted). */
export const GSC_MAX_CALLS_PER_VIEW = 8;
export const GSC_RANGES = [7, 28, 90] as const;
export type GscDays = (typeof GSC_RANGES)[number];

export class GscError extends Error {
  constructor(public status: number | null, message: string) { super(message); }
}

// ——— Credentials ———

export type ServiceAccount = { clientEmail: string; privateKey: string };
export type CredentialSource = "env" | "file";

/** Accepts the downloaded JSON key as-is or base64-encoded. Returns null for anything that is not a usable key. */
export function parseServiceAccount(raw: string): ServiceAccount | null {
  const text = raw.trim();
  let json: unknown;
  try {
    json = JSON.parse(text.startsWith("{") ? text : Buffer.from(text, "base64").toString("utf8"));
  } catch {
    return null;
  }
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  const email = typeof o.client_email === "string" ? o.client_email.trim() : "";
  const key = typeof o.private_key === "string" ? o.private_key.replace(/\\n/g, "\n") : "";
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || !/-----BEGIN (RSA )?PRIVATE KEY-----/.test(key)) return null;
  // token_uri from the file is deliberately ignored: the token request always goes to Google's fixed endpoint.
  return { clientEmail: email, privateKey: key };
}

export type CredentialState = { account: ServiceAccount | null; source: CredentialSource | null; error?: string };

/** GSC_SERVICE_ACCOUNT_JSON wins over the secret file. Never returns or logs any part of the key to callers outside this module. */
export function loadServiceAccount(file = GSC_SECRET_FILE): CredentialState {
  const raw = env.gscServiceAccountJson;
  if (raw) {
    const account = parseServiceAccount(raw);
    return account ? { account, source: "env" } : { account: null, source: "env", error: "GSC_SERVICE_ACCOUNT_JSON is set but is not a valid service-account key (raw JSON or base64)." };
  }
  try {
    if (existsSync(file)) {
      const account = parseServiceAccount(readFileSync(file, "utf8"));
      return account ? { account, source: "file" } : { account: null, source: "file", error: "The secret file exists but is not a valid service-account key." };
    }
  } catch {
    return { account: null, source: "file", error: "The secret file exists but could not be read." };
  }
  return { account: null, source: null };
}

/** The Search Console property the API is queried for: GSC_PROPERTY, else GSC_SITE_URL. */
export function gscProperty(): string | undefined {
  return env.gscProperty ?? env.gscSiteUrl;
}

/** Secret-free summary for admin screens. */
export function gscConfig(file = GSC_SECRET_FILE) {
  const c = loadServiceAccount(file);
  const property = gscProperty();
  return { credentials: c.account ? ("valid" as const) : c.source ? ("invalid" as const) : ("missing" as const), source: c.source, error: c.error, property: property ?? null, configured: !!c.account && !!property };
}

// ——— JWT + token ———

const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64url");

/** RS256 JWT assertion for the OAuth 2.0 JWT-bearer grant (RFC 7523), valid for one hour. */
export function buildJwt(sa: ServiceAccount, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.clientEmail, scope: GSC_SCOPE, aud: GSC_TOKEN_URI, iat: nowSec, exp: nowSec + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(sa.privateKey);
  return `${header}.${claims}.${b64url(sig)}`;
}

let tokenCache: { token: string; exp: number; who: string } | null = null;
export function clearGscTokenCache() { tokenCache = null; }

export async function getAccessToken(sa: ServiceAccount, now = Date.now()): Promise<string> {
  const who = createHash("sha256").update(sa.clientEmail).digest("hex");
  if (tokenCache && tokenCache.who === who && tokenCache.exp - 60_000 > now) return tokenCache.token;
  const res = await providerFetch("gsc", GSC_TOKEN_URI, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: buildJwt(sa, Math.floor(now / 1000)) }).toString(),
  }, { retries: 0, timeoutMs: 8000 });
  if (!res.ok) throw new GscError(res.status, `Google rejected the service-account token request (HTTP ${res.status}).`);
  const j = (await res.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
  if (!j || typeof j.access_token !== "string") throw new GscError(res.status, "Google answered the token request without an access token.");
  const ttl = typeof j.expires_in === "number" && j.expires_in > 0 ? j.expires_in : 3600;
  tokenCache = { token: j.access_token, exp: now + ttl * 1000, who };
  return j.access_token;
}

async function authed(sa: ServiceAccount, url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken(sa);
  return providerFetch("gsc", url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, Accept: "application/json" } }, { retries: 1, timeoutMs: 15_000 });
}

/** sites.list — the properties this service account can read. Used by "Test connection". */
export async function listSites(sa: ServiceAccount): Promise<{ status: number; sites: { siteUrl: string; permissionLevel: string }[] }> {
  const res = await authed(sa, `${API}/sites`);
  if (!res.ok) throw new GscError(res.status, `sites.list failed (HTTP ${res.status}).`);
  const j = (await res.json().catch(() => ({}))) as { siteEntry?: { siteUrl?: unknown; permissionLevel?: unknown }[] };
  const sites = (j.siteEntry ?? []).filter((s) => typeof s.siteUrl === "string").map((s) => ({ siteUrl: String(s.siteUrl), permissionLevel: String(s.permissionLevel ?? "unknown") }));
  return { status: res.status, sites };
}

// ——— Search Analytics ———

export type DataState = "all" | "final";
export type Dimension = "date" | "query" | "page" | "country" | "device";
export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type SaRequest = { startDate: string; endDate: string; dimensions: Dimension[]; dataState: DataState; rowLimit: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Validates a searchanalytics.query response; anything malformed is dropped rather than trusted. */
export function parseRows(json: unknown): GscRow[] {
  const rows = (json as { rows?: unknown })?.rows;
  if (!Array.isArray(rows)) return [];
  const out: GscRow[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const keys = Array.isArray(o.keys) ? o.keys.map((k) => String(k)) : [];
    out.push({ keys, clicks: num(o.clicks), impressions: num(o.impressions), ctr: num(o.ctr), position: num(o.position) });
  }
  return out;
}

export type Budget = { max: number; used: number };
export const newBudget = (max = GSC_MAX_CALLS_PER_VIEW): Budget => ({ max, used: 0 });

export type CachedRows = { rows: GscRow[]; fetchedAt: Date; cached: boolean; stale?: boolean };

/** One searchanalytics.query, served from the 6-hour PostgreSQL cache when possible. */
export async function cachedQuery(sa: ServiceAccount, property: string, req: SaRequest, budget: Budget, now = Date.now()): Promise<CachedRows> {
  const key = "sa:" + createHash("sha256").update(JSON.stringify({ property, ...req })).digest("hex").slice(0, 48);
  const hit = await db.gscCache.findUnique({ where: { key } }).catch(() => null);
  if (hit && now - hit.fetchedAt.getTime() < GSC_CACHE_MS) return { rows: parseRows(hit.data), fetchedAt: hit.fetchedAt, cached: true };
  if (budget.used >= budget.max) {
    if (hit) return { rows: parseRows(hit.data), fetchedAt: hit.fetchedAt, cached: true, stale: true };
    throw new GscError(null, `Skipped: the per-view limit of ${budget.max} live Search Console calls was reached. Reload later to fill the cache.`);
  }
  budget.used++;
  const res = await authed(sa, `${API}/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...req, type: "web", aggregationType: "auto" }),
  });
  if (!res.ok) throw new GscError(res.status, `searchanalytics.query failed (HTTP ${res.status}).`);
  const json = await res.json().catch(() => null);
  const rows = parseRows(json);
  const data = { rows } as unknown as Prisma.InputJsonValue;
  const fetchedAt = new Date(now);
  await db.gscCache.upsert({ where: { key }, create: { key, data, fetchedAt }, update: { data, fetchedAt } }).catch(() => {});
  return { rows, fetchedAt, cached: false };
}

// ——— Pure calculations (unit-tested with fixtures) ———

export type Period = { start: string; end: string };
const day = (d: Date) => d.toISOString().slice(0, 10);
export function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return day(d);
}

/** Current period ends yesterday (UTC; today is always incomplete); the previous period is the same length right before it. */
export function gscPeriods(days: GscDays, now = new Date()): { cur: Period; prev: Period } {
  const end = addDaysIso(day(now), -1);
  const start = addDaysIso(end, -(days - 1));
  const prevEnd = addDaysIso(start, -1);
  return { cur: { start, end }, prev: { start: addDaysIso(prevEnd, -(days - 1)), end: prevEnd } };
}

export type Totals = { clicks: number; impressions: number; ctr: number; position: number };

/** Sums clicks and impressions; CTR from the sums; position weighted by impressions (how Search Console aggregates it). */
export function totals(rows: GscRow[]): Totals {
  let clicks = 0, impressions = 0, wpos = 0;
  for (const r of rows) { clicks += r.clicks; impressions += r.impressions; wpos += r.position * r.impressions; }
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? wpos / impressions : 0 };
}

export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return cur ? null : 0;
  return (cur - prev) / prev;
}

export const inPeriod = (rows: GscRow[], p: Period) => rows.filter((r) => r.keys[0] >= p.start && r.keys[0] <= p.end);

/**
 * Days whose numbers are still preliminary: present in the "all" data but not yet in the "final" data.
 * If the final query is unavailable, the last 3 days are assumed preliminary (Search Console's usual lag).
 */
export function preliminaryDays(allDates: string[], finalDates: string[] | null, period: Period): string[] {
  const cur = allDates.filter((d) => d >= period.start && d <= period.end).sort();
  if (finalDates === null) return [0, 1, 2].map((i) => addDaysIso(period.end, -i)).filter((d) => d >= period.start).sort();
  const fin = new Set(finalDates);
  return cur.filter((d) => !fin.has(d));
}

/** One point per calendar day of the period; days Search Console returned no row for are zero. */
export function dailySeries(rows: GscRow[], p: Period): Omit<TrendPoint, "preliminary">[] {
  const by = new Map(rows.map((r) => [r.keys[0], r]));
  const out: Omit<TrendPoint, "preliminary">[] = [];
  for (let d = p.start; d <= p.end; d = addDaysIso(d, 1)) {
    const r = by.get(d);
    out.push({ date: d, clicks: r?.clicks ?? 0, impressions: r?.impressions ?? 0, ctr: r?.ctr ?? 0, position: r?.position ?? 0 });
  }
  return out;
}

export type Opportunity = { key: string; clicks: number; impressions: number; ctr: number; position: number };
const opp = (r: GscRow): Opportunity => ({ key: r.keys[0] ?? "", clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });

/** Many impressions, few clicks: the snippet (title/description) may not match the query intent. */
export function lowCtr(rows: GscRow[], o: { minImpressions?: number; maxCtr?: number; limit?: number } = {}): Opportunity[] {
  const minI = o.minImpressions ?? 100, maxC = o.maxCtr ?? 0.02;
  return rows.filter((r) => r.impressions >= minI && r.ctr < maxC).sort((a, b) => b.impressions - a.impressions).slice(0, o.limit ?? 20).map(opp);
}

/** Queries ranking on pages 2–3 (average position 11–30 when rounded), ordered by impressions. */
export function strikingDistance(rows: GscRow[], o: { min?: number; max?: number; minImpressions?: number; limit?: number } = {}): Opportunity[] {
  const min = o.min ?? 11, max = o.max ?? 30;
  return rows.filter((r) => Math.round(r.position) >= min && Math.round(r.position) <= max && r.impressions >= (o.minImpressions ?? 1)).sort((a, b) => b.impressions - a.impressions).slice(0, o.limit ?? 20).map(opp);
}

export type Decline = { key: string; prevClicks: number; curClicks: number; change: number; delta: number };

/** Pages that lost clicks against the previous period (only pages with at least `minPrevClicks` before). */
export function decliningPages(cur: GscRow[], prev: GscRow[], o: { minPrevClicks?: number; limit?: number } = {}): Decline[] {
  const now = new Map(cur.map((r) => [r.keys[0], r.clicks]));
  return prev
    .filter((p) => p.clicks >= (o.minPrevClicks ?? 5))
    .map((p) => { const c = now.get(p.keys[0]) ?? 0; return { key: p.keys[0], prevClicks: p.clicks, curClicks: c, delta: c - p.clicks, change: (c - p.clicks) / p.clicks }; })
    .filter((d) => d.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, o.limit ?? 20);
}

/** Queries with impressions now that did not appear at all in the previous period's rows. */
export function newQueries(cur: GscRow[], prev: GscRow[], o: { minImpressions?: number; limit?: number } = {}): Opportunity[] {
  const before = new Set(prev.map((r) => r.keys[0]));
  return cur.filter((r) => !before.has(r.keys[0]) && r.impressions >= (o.minImpressions ?? 1)).sort((a, b) => b.impressions - a.impressions).slice(0, o.limit ?? 20).map(opp);
}

// ——— Report for /admin/seo ———

export type TrendPoint = { date: string; clicks: number; impressions: number; ctr: number; position: number; preliminary: boolean };
export type GscReport =
  | { state: "disabled" | "unconfigured"; detail: string }
  | { state: "error"; status: number | null; detail: string }
  | {
      state: "ok";
      property: string;
      days: GscDays;
      periods: { cur: Period; prev: Period };
      totals: { cur: Totals; prev: Totals; curFinal: Totals | null };
      trend: TrendPoint[];
      /** Previous period, day-aligned with `trend` (same index = same offset from the period start). */
      trendPrev: TrendPoint[];
      preliminary: string[];
      top: { queries: Opportunity[]; pages: Opportunity[]; countries: Opportunity[]; devices: Opportunity[] };
      opportunities: { lowCtr: Opportunity[]; striking: Opportunity[]; declining: Decline[]; newQueries: Opportunity[] };
      oldestFetch: Date;
      calls: { live: number; cached: number; max: number };
      warnings: string[];
    };

export function parseGscDays(v: unknown): GscDays {
  const n = Number(v);
  return (GSC_RANGES as readonly number[]).includes(n) ? (n as GscDays) : 28;
}

export async function gscReport(days: GscDays, now = new Date(), budget = newBudget()): Promise<GscReport> {
  if (!(await flag("flag.gsc").catch(() => false))) return { state: "disabled", detail: "The Search Console kill switch (flag.gsc) is off, so the API is not called." };
  const c = loadServiceAccount();
  const property = gscProperty();
  if (!c.account) return { state: "unconfigured", detail: c.error ?? "No service account: set GSC_SERVICE_ACCOUNT_JSON or provide the secret file." };
  if (!property) return { state: "unconfigured", detail: "No property: set GSC_SITE_URL (or GSC_PROPERTY)." };
  const sa = c.account;
  const periods = gscPeriods(days, now);
  const both: Pick<SaRequest, "startDate" | "endDate"> = { startDate: periods.prev.start, endDate: periods.cur.end };
  const curR = { startDate: periods.cur.start, endDate: periods.cur.end };
  const prevR = { startDate: periods.prev.start, endDate: periods.prev.end };
  const warnings: string[] = [];
  const results: CachedRows[] = [];
  const track = (r: CachedRows) => { results.push(r); if (r.stale) warnings.push("Some sections show cached data older than 6 hours because the per-view call limit was reached."); return r; };

  // The first call doubles as the auth/permission check, so a bad key costs one call, not eight.
  let dateAll: CachedRows;
  try {
    dateAll = track(await cachedQuery(sa, property, { ...both, dimensions: ["date"], dataState: "all", rowLimit: 200 }, budget, now.getTime()));
  } catch (e) {
    const status = e instanceof GscError ? e.status : null;
    const detail = e instanceof GscError ? e.message : "Search Console could not be reached.";
    return { state: "error", status, detail };
  }
  const soft = async (label: string, req: SaRequest): Promise<GscRow[] | null> => {
    try { return track(await cachedQuery(sa, property, req, budget, now.getTime())).rows; } catch (e) { warnings.push(`${label}: ${e instanceof Error ? e.message : "failed"}`); return null; }
  };
  const [dateFinal, qCur, qPrev, pCur, pPrev, country, device] = await Promise.all([
    soft("Final data", { ...both, dimensions: ["date"], dataState: "final", rowLimit: 200 }),
    soft("Queries", { ...curR, dimensions: ["query"], dataState: "all", rowLimit: 1000 }),
    soft("Queries (previous period)", { ...prevR, dimensions: ["query"], dataState: "all", rowLimit: 1000 }),
    soft("Pages", { ...curR, dimensions: ["page"], dataState: "all", rowLimit: 500 }),
    soft("Pages (previous period)", { ...prevR, dimensions: ["page"], dataState: "all", rowLimit: 500 }),
    soft("Countries", { ...curR, dimensions: ["country"], dataState: "all", rowLimit: 50 }),
    soft("Devices", { ...curR, dimensions: ["device"], dataState: "all", rowLimit: 10 }),
  ]);
  const curDates = inPeriod(dateAll.rows, periods.cur);
  const prelim = preliminaryDays(curDates.map((r) => r.keys[0]), dateFinal ? dateFinal.map((r) => r.keys[0]) : null, periods.cur);
  const pre = new Set(prelim);
  const sortBy = (rows: GscRow[] | null, n: number) => (rows ?? []).slice().sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, n).map(opp);
  return {
    state: "ok",
    property,
    days,
    periods,
    totals: { cur: totals(curDates), prev: totals(inPeriod(dateAll.rows, periods.prev)), curFinal: dateFinal ? totals(inPeriod(dateFinal, periods.cur)) : null },
    trend: dailySeries(dateAll.rows, periods.cur).map((p) => ({ ...p, preliminary: pre.has(p.date) })),
    trendPrev: dailySeries(dateAll.rows, periods.prev).map((p) => ({ ...p, preliminary: false })),
    preliminary: prelim,
    top: { queries: sortBy(qCur, 25), pages: sortBy(pCur, 25), countries: sortBy(country, 15), devices: sortBy(device, 5) },
    opportunities: {
      lowCtr: lowCtr(qCur ?? []),
      striking: strikingDistance(qCur ?? []),
      declining: pCur && pPrev ? decliningPages(pCur, pPrev) : [],
      newQueries: qCur && qPrev ? newQueries(qCur, qPrev) : [],
    },
    oldestFetch: results.reduce((a, r) => (r.fetchedAt < a ? r.fetchedAt : a), now),
    calls: { live: budget.used, cached: results.filter((r) => r.cached).length, max: budget.max },
    warnings: [...new Set(warnings)],
  };
}
