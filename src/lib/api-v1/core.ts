import { NextResponse, type NextRequest } from "next/server";
import { db } from "../db";
import { sha256 } from "../crypto";
import { rateLimit } from "../ratelimit";
import { logError } from "../usage";
import { API_KEY_RE } from "../apikeys";

/**
 * Developer API v1: shared plumbing for every /api/v1/* route.
 *
 * - Authentication is the `Authorization: Bearer <key>` header only. Nothing here reads cookies or the
 *   session, so a signed-in browser gains nothing and cross-site requests cannot act as a user.
 * - Read-only GET computations: no same-origin (CSRF) check, CORS open to any origin, credentials never allowed.
 * - Errors always have the shape { error: { code, message } }.
 */
export const API_V1_LIMIT_PER_MIN = 60;
export const API_V1_LIMIT_PER_DAY = 5000;
export const ATTRIBUTION = "Data and tools by CS2Police.com";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Expose-Headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit-Day, X-RateLimit-Remaining-Day, Retry-After",
  "Access-Control-Max-Age": "86400",
};

const BASE_HEADERS: Record<string, string> = { ...CORS_HEADERS, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", Vary: "Authorization" };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public headers: Record<string, string> = {}) { super(message); }
}

export function apiJson(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { ...BASE_HEADERS, ...headers } });
}

export function apiFail(e: ApiError, headers: Record<string, string> = {}) {
  return apiJson({ error: { code: e.code, message: e.message } }, e.status, { ...headers, ...e.headers });
}

/** CORS preflight. Browsers send it because of the Authorization header; it carries no key and needs none. */
export function preflight() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export type ApiCaller = { keyId: string; userId: string };

/** Resolves the bearer key. Never falls back to a cookie. */
export async function authenticate(req: Request): Promise<ApiCaller> {
  const h = req.headers.get("authorization");
  if (!h) throw new ApiError(401, "missing_key", "Send your API key in the Authorization header: 'Authorization: Bearer <key>'.", { "WWW-Authenticate": 'Bearer realm="CS2Police API v1"' });
  const m = /^Bearer\s+(\S+)$/i.exec(h.trim());
  if (!m || !API_KEY_RE.test(m[1])) throw new ApiError(401, "invalid_key", "The Authorization header is malformed. Expected 'Bearer cs2p_…'.", { "WWW-Authenticate": 'Bearer realm="CS2Police API v1", error="invalid_token"' });
  const k = await db.apiKey.findUnique({ where: { keyHash: sha256(m[1]) }, select: { id: true, userId: true, revokedAt: true } });
  if (!k) throw new ApiError(401, "invalid_key", "This API key is not recognised.", { "WWW-Authenticate": 'Bearer realm="CS2Police API v1", error="invalid_token"' });
  if (k.revokedAt) throw new ApiError(401, "revoked_key", "This API key has been revoked. Create a new one in your dashboard.");
  const owner = await db.user.findUnique({ where: { id: k.userId }, select: { state: true } });
  if (!owner || owner.state !== "ACTIVE") throw new ApiError(403, "account_inactive", "The account that owns this API key is not active.");
  return { keyId: k.id, userId: k.userId };
}

const secondsUntil = (d: Date) => Math.max(1, Math.ceil((d.getTime() - Date.now()) / 1000));

/**
 * Per-key limits: API_V1_LIMIT_PER_MIN per rolling minute window and API_V1_LIMIT_PER_DAY per UTC day.
 * Returns the X-RateLimit-* headers for the response, or throws a 429 with Retry-After.
 */
export async function enforceLimits(caller: ApiCaller): Promise<Record<string, string>> {
  const min = await rateLimit(`apiv1:m:${caller.keyId}`, API_V1_LIMIT_PER_MIN, 60);
  const minuteHeaders = { "X-RateLimit-Limit": String(API_V1_LIMIT_PER_MIN), "X-RateLimit-Remaining": String(min.remaining), "X-RateLimit-Reset": String(Math.ceil(min.resetAt.getTime() / 1000)) };
  if (!min.ok) {
    throw new ApiError(429, "rate_limited", `Rate limit exceeded: ${API_V1_LIMIT_PER_MIN} requests per minute per key.`, { ...minuteHeaders, "Retry-After": String(secondsUntil(min.resetAt)) });
  }
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const rows = await db.$queryRaw<{ requestsToday: number }[]>`
    UPDATE "ApiKey" SET
      "lastUsedAt" = ${now},
      "requestsTotal" = "requestsTotal" + 1,
      "requestsToday" = CASE WHEN "requestsDay" = ${day} THEN "requestsToday" + 1 ELSE 1 END,
      "requestsDay" = ${day}
    WHERE "id" = ${caller.keyId}
    RETURNING "requestsToday"`;
  const used = rows[0]?.requestsToday ?? 1;
  const headers = { ...minuteHeaders, "X-RateLimit-Limit-Day": String(API_V1_LIMIT_PER_DAY), "X-RateLimit-Remaining-Day": String(Math.max(0, API_V1_LIMIT_PER_DAY - used)) };
  if (used > API_V1_LIMIT_PER_DAY) {
    const midnight = new Date(`${day}T00:00:00.000Z`).getTime() + 86400_000;
    throw new ApiError(429, "daily_limit", `Daily limit exceeded: ${API_V1_LIMIT_PER_DAY} requests per key per UTC day.`, { ...headers, "Retry-After": String(secondsUntil(new Date(midnight))) });
  }
  return headers;
}

export type EndpointResult = Record<string, unknown> & { url: string };
type Ctx<P> = { params: Promise<P> };

/** Wraps one endpoint: key → limits → handler, with attribution added to every successful body. */
export function v1<P = Record<string, string>>(fn: (sp: URLSearchParams, params: P) => EndpointResult | Promise<EndpointResult>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    let limitHeaders: Record<string, string> = {};
    try {
      const caller = await authenticate(req);
      limitHeaders = await enforceLimits(caller);
      const data = await fn(new URL(req.url).searchParams, await ctx.params);
      return apiJson(withAttribution(data), 200, limitHeaders);
    } catch (e) {
      if (e instanceof ApiError) return apiFail(e, limitHeaders);
      const msg = e instanceof Error ? e.message : String(e);
      void logError("api", msg, new URL(req.url).pathname);
      console.error(JSON.stringify({ level: "error", at: "api.v1", path: new URL(req.url).pathname, msg }));
      return apiFail(new ApiError(500, "internal", "Something went wrong on our side. Please try again."), limitHeaders);
    }
  };
}

/** The exact body an endpoint returns (also used to render the real examples on /developers). */
export function withAttribution(data: EndpointResult) {
  return { ...data, attribution: ATTRIBUTION };
}
