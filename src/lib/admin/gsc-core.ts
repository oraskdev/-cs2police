/**
 * Google Search Console: pure, dependency-free helpers (config parsing, JWT signing, date windows,
 * CTR curve and opportunity scoring). No I/O here so every rule is unit-testable; the networked part
 * lives in `gsc.ts`. Recommendations are deterministic and data-driven — no AI is involved.
 */
import { createSign } from "node:crypto";

export const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters";
export const GSC_TOKEN_URL = "https://oauth2.googleapis.com/token";

export type ServiceAccount = { client_email: string; private_key: string; token_uri: string };
export type GscRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

export class GscConfigError extends Error {}

/**
 * Parses `GSC_SERVICE_ACCOUNT_JSON`: raw JSON, or base64 of it (anything not starting with `{`).
 * Returns null when unset. Error messages never include any part of the value.
 */
export function parseServiceAccount(raw: string | undefined | null): ServiceAccount | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  let text = v;
  if (!v.startsWith("{")) {
    try { text = Buffer.from(v, "base64").toString("utf8").trim(); } catch { throw new GscConfigError("GSC_SERVICE_ACCOUNT_JSON is neither JSON nor base64-encoded JSON."); }
  }
  let o: Record<string, unknown>;
  try { o = JSON.parse(text) as Record<string, unknown>; } catch { throw new GscConfigError("GSC_SERVICE_ACCOUNT_JSON is neither JSON nor base64-encoded JSON."); }
  if (!o || typeof o !== "object") throw new GscConfigError("GSC_SERVICE_ACCOUNT_JSON must be a JSON object.");
  const email = o.client_email, key = o.private_key;
  if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new GscConfigError("The service-account key has no valid client_email.");
  if (typeof key !== "string" || !key.includes("PRIVATE KEY")) throw new GscConfigError("The service-account key has no private_key.");
  return { client_email: email, private_key: key.replace(/\\n/g, "\n"), token_uri: safeTokenUri(o.token_uri) };
}

/** Only Google's own HTTPS token endpoints are accepted; anything else falls back to the default. */
function safeTokenUri(v: unknown): string {
  if (typeof v !== "string") return GSC_TOKEN_URL;
  try {
    const u = new URL(v);
    if (u.protocol === "https:" && (u.hostname === "oauth2.googleapis.com" || u.hostname.endsWith(".googleapis.com"))) return u.toString();
  } catch { /* fall through */ }
  return GSC_TOKEN_URL;
}

/** Property: GSC_SITE_URL, else the legacy GSC_PROPERTY, else the public origin + "/". */
export function resolveSiteUrl(siteUrl: string | undefined, legacyProperty: string | undefined, origin: string): string {
  const pick = (siteUrl ?? "").trim() || (legacyProperty ?? "").trim();
  if (pick) return pick.startsWith("sc-domain:") || pick.endsWith("/") ? pick : pick + "/";
  return origin.replace(/\/+$/, "") + "/";
}

const b64url = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

export function buildJwtClaims(sa: ServiceAccount, nowSec: number) {
  return { iss: sa.client_email, scope: GSC_SCOPE, aud: sa.token_uri || GSC_TOKEN_URL, iat: nowSec, exp: nowSec + 3600 };
}

/** RS256 JWT for the OAuth2 JWT-bearer grant. */
export function signJwt(sa: ServiceAccount, nowSec: number): string {
  const unsigned = b64url({ alg: "RS256", typ: "JWT" }) + "." + b64url(buildJwtClaims(sa, nowSec));
  return unsigned + "." + createSign("RSA-SHA256").update(unsigned).end().sign(sa.private_key).toString("base64url");
}

/** Short admin-facing error: HTTP status + Google's own message. Never tokens or request bodies. */
export function googleErrorMessage(status: number, body: string): string {
  let msg = "";
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; error_description?: string };
    msg = typeof j.error === "object" && j.error?.message ? j.error.message : j.error_description ?? (typeof j.error === "string" ? j.error : "");
  } catch { /* not JSON */ }
  msg = msg.replace(/ya29\.[\w.-]+/g, "[token]").replace(/\s+/g, " ").trim().slice(0, 220);
  return `Google API HTTP ${status}${msg ? `: ${msg}` : ""}`;
}

// ——— Date windows ———
const day = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/**
 * End = yesterday, queried with dataState "all": the last 2–3 days are preliminary and may still change, but a new site
 * would otherwise show no data at all. Current = 28 days ending there; previous = the 28 days before.
 */
export function gscWindows(now: Date) {
  const end = addDays(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())), -1);
  return {
    cur: { start: day(addDays(end, -27)), end: day(end) },
    prev: { start: day(addDays(end, -55)), end: day(addDays(end, -28)) },
  };
}

// ——— CTR curve ———
const CURVE = [0.28, 0.15, 0.11, 0.08, 0.07, 0.05, 0.045, 0.04, 0.035, 0.03];

/** Typical organic CTR for an average position (linear between whole positions; long tail after 10). */
export function expectedCtr(position: number): number {
  if (!Number.isFinite(position) || position <= 1) return CURVE[0];
  if (position <= 10) {
    const lo = Math.floor(position), hi = Math.ceil(position);
    const a = CURVE[lo - 1], b = CURVE[hi - 1];
    return a + (b - a) * (position - lo);
  }
  if (position <= 20) return 0.03 - (0.02 * (position - 10)) / 10; // 3% → 1%
  return 0.005;
}

// ——— KPIs ———
export type Totals = { clicks: number; impressions: number; ctr: number; position: number };
export function kpiDeltas(cur: Totals | null, prev: Totals | null) {
  const rel = (a: number, b: number) => (b > 0 ? (a - b) / b : null);
  if (!cur || !prev) return { clicks: null, impressions: null, ctr: null, position: null };
  return { clicks: rel(cur.clicks, prev.clicks), impressions: rel(cur.impressions, prev.impressions), ctr: cur.ctr - prev.ctr, position: cur.position - prev.position };
}

// ——— Opportunities ———
export type OpportunityKind = "striking" | "low_ctr" | "decay" | "cannibal";
export type Opportunity = { kind: OpportunityKind; page: string; query: string | null; metric: string; action: string; gain: number };

export function thresholds(totalImpressions: number, totalPrevClicks: number) {
  return {
    minImpressions: Math.max(20, Math.round(totalImpressions * 0.005)),
    minPrevClicks: Math.max(10, Math.round(totalPrevClicks * 0.005)),
  };
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const pos = (v: number) => v.toFixed(1);

/**
 * Turns Search Console rows into prioritized actions, sorted by estimated extra clicks per 28 days.
 * - queryPage: rows with dimensions [query, page] for the current window
 * - pagesCur / pagesPrev: rows with dimension [page] for the current and previous windows
 */
export function buildOpportunities(input: { totalImpressions: number; totalPrevClicks: number; queryPage: GscRow[]; pagesCur: GscRow[]; pagesPrev: GscRow[] }, limit = 60): Opportunity[] {
  const { minImpressions, minPrevClicks } = thresholds(input.totalImpressions, input.totalPrevClicks);
  const out: Opportunity[] = [];
  const qp = input.queryPage.filter((r) => r.keys && r.keys.length >= 2);

  for (const r of qp) {
    const [query, page] = r.keys as [string, string];
    // Striking distance: page 1 bottom / page 2 with real demand.
    if (r.position >= 4 && r.position <= 20 && r.impressions >= minImpressions) {
      const gain = r.impressions * Math.max(0, expectedCtr(3) - r.ctr);
      if (gain > 0) out.push({ kind: "striking", page, query, metric: `Position ${pos(r.position)} · ${r.impressions.toLocaleString("en-US")} impressions`, action: `Strengthen this page for “${query}”: use the query in the title, H1 and intro, answer it directly near the top, and add internal links from related pages.`, gain });
    }
    // Low CTR for the position: already ranking on page 1 but under-clicked.
    if (r.position <= 10 && r.impressions >= minImpressions * 2) {
      const exp = expectedCtr(r.position);
      if (r.ctr < exp * 0.5) out.push({ kind: "low_ctr", page, query, metric: `CTR ${pct(r.ctr)} at position ${pos(r.position)} (typical ≈ ${pct(exp)})`, action: `Rewrite the title and meta description so they match the intent of “${query}” and give a reason to click (specific benefit, number, freshness).`, gain: r.impressions * (exp - r.ctr) });
    }
  }

  // Decaying pages: clicks down ≥ 30% with meaningful previous volume.
  const curClicks = new Map(input.pagesCur.map((r) => [r.keys?.[0] ?? "", r.clicks]));
  for (const r of input.pagesPrev) {
    const page = r.keys?.[0];
    if (!page || r.clicks < minPrevClicks) continue;
    const now = curClicks.get(page) ?? 0;
    if (now <= r.clicks * 0.7) out.push({ kind: "decay", page, query: null, metric: `Clicks ${r.clicks.toLocaleString("en-US")} → ${now.toLocaleString("en-US")} (${pct((now - r.clicks) / r.clicks)})`, action: "Refresh the content: update facts and dates, cover what currently ranks for its queries, fix broken parts, and re-link it from newer pages.", gain: r.clicks - now });
  }

  // Cannibalization: one query, two or more of our pages each with impressions.
  const byQuery = new Map<string, GscRow[]>();
  for (const r of qp) { const q = r.keys![0]; byQuery.set(q, [...(byQuery.get(q) ?? []), r]); }
  const perPageMin = Math.max(10, Math.ceil(minImpressions / 2));
  for (const [query, rows] of byQuery) {
    const competing = rows.filter((r) => r.impressions >= perPageMin);
    const impr = competing.reduce((a, r) => a + r.impressions, 0);
    if (competing.length < 2 || impr < minImpressions) continue;
    competing.sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions || a.position - b.position);
    const best = competing[0], clicks = competing.reduce((a, r) => a + r.clicks, 0);
    const gain = Math.max(0, impr * expectedCtr(Math.min(...competing.map((r) => r.position))) - clicks);
    out.push({ kind: "cannibal", page: best.keys![1], query, metric: `${competing.length} pages share ${impr.toLocaleString("en-US")} impressions`, action: `Pick ${best.keys![1]} as the target for “${query}”: merge or differentiate ${competing.slice(1).map((r) => r.keys![1]).join(", ")}, point their internal links at the target, and use rel=canonical or a redirect where they duplicate it.`, gain });
  }

  return out.sort((a, b) => b.gain - a.gain).slice(0, limit).map((o) => ({ ...o, gain: Math.round(o.gain * 10) / 10 }));
}
