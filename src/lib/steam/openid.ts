import { db } from "../db";
import { env } from "../env";
import { hmac, randomToken, safeEqual } from "../crypto";
import { isSteamId64 } from "./ids";

/** Steam's one official OpenID 2.0 endpoint. Never configurable from user input. */
export const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";
const NS = "http://specs.openid.net/auth/2.0";
const IDENTIFIER_SELECT = "http://specs.openid.net/auth/2.0/identifier_select";
const CLAIMED_ID_RE = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/;

export function returnUrl(): string {
  return `${env.origin}/api/auth/steam/callback`;
}

/** Builds the redirect URL plus a state token that the caller stores in an HttpOnly cookie. */
export function buildLoginRedirect(next: string): { url: string; state: string; stateCookie: string } {
  const state = randomToken(18);
  const ret = new URL(returnUrl());
  ret.searchParams.set("state", state);
  const p = new URLSearchParams({
    "openid.ns": NS,
    "openid.mode": "checkid_setup",
    "openid.return_to": ret.toString(),
    "openid.realm": env.origin,
    "openid.identity": IDENTIFIER_SELECT,
    "openid.claimed_id": IDENTIFIER_SELECT,
  });
  const payload = `${state}|${safeNext(next)}|${Date.now()}`;
  return { url: `${STEAM_OPENID_ENDPOINT}?${p}`, state, stateCookie: `${Buffer.from(payload).toString("base64url")}.${hmac(payload, "openid-state")}` };
}

/** Only same-site relative paths are allowed as post-login destinations (no open redirect). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.length > 300) return "/dashboard";
  return next;
}

export function readStateCookie(cookie: string | undefined): { state: string; next: string } | null {
  if (!cookie) return null;
  const [b, sig] = cookie.split(".");
  if (!b || !sig) return null;
  const payload = Buffer.from(b, "base64url").toString();
  if (!safeEqual(sig, hmac(payload, "openid-state"))) return null;
  const [state, next, ts] = payload.split("|");
  if (!state || Date.now() - Number(ts) > 10 * 60_000) return null;
  return { state, next: safeNext(next) };
}

export type VerifyResult = { ok: true; steamId: string } | { ok: false; error: string };
type Verifier = (body: URLSearchParams) => Promise<string>;

const steamVerifier: Verifier = async (body) => {
  const res = await fetch(STEAM_OPENID_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
    redirect: "error",
  });
  return res.text();
};

/**
 * Verifies a positive assertion: mode, endpoint, exact return_to, claimed_id shape,
 * signed-field coverage, nonce freshness + single use, then direct verification with Steam.
 */
export async function verifyAssertion(params: URLSearchParams, expectedState: string, verifier: Verifier = steamVerifier): Promise<VerifyResult> {
  const g = (k: string) => params.get(`openid.${k}`) ?? "";
  if (g("mode") !== "id_res") return { ok: false, error: g("mode") === "cancel" ? "cancelled" : "bad_mode" };
  if (g("ns") !== NS) return { ok: false, error: "bad_ns" };
  if (g("op_endpoint") !== STEAM_OPENID_ENDPOINT) return { ok: false, error: "bad_endpoint" };

  // Exact return_to match, including our state parameter.
  let ret: URL;
  try { ret = new URL(g("return_to")); } catch { return { ok: false, error: "bad_return_to" }; }
  if (`${ret.origin}${ret.pathname}` !== returnUrl()) return { ok: false, error: "bad_return_to" };
  const st = ret.searchParams.get("state") ?? "";
  if (!expectedState || !safeEqual(st, expectedState) || params.get("state") !== expectedState) return { ok: false, error: "bad_state" };

  const m = CLAIMED_ID_RE.exec(g("claimed_id"));
  if (!m || g("identity") !== g("claimed_id") || !isSteamId64(m[1])) return { ok: false, error: "bad_claimed_id" };

  const signed = g("signed").split(",");
  for (const f of ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"]) {
    if (!signed.includes(f)) return { ok: false, error: "unsigned_field" };
  }

  // Nonce: ISO timestamp prefix must be recent, and each nonce is accepted once.
  const nonce = g("response_nonce");
  const ts = Date.parse(nonce.slice(0, 20));
  if (!nonce || nonce.length > 255 || Number.isNaN(ts) || Math.abs(Date.now() - ts) > 5 * 60_000) return { ok: false, error: "stale_nonce" };
  try {
    await db.openIdNonce.create({ data: { nonce } });
  } catch {
    return { ok: false, error: "replayed_nonce" };
  }

  // Direct verification with the provider (stateless mode).
  const body = new URLSearchParams();
  for (const [k, v] of params) if (k.startsWith("openid.")) body.set(k, v);
  body.set("openid.mode", "check_authentication");
  let text: string;
  try { text = await verifier(body); } catch { return { ok: false, error: "provider_unreachable" }; }
  if (!/(^|\n)is_valid\s*:\s*true\s*(\n|$)/.test(text)) return { ok: false, error: "not_valid" };
  return { ok: true, steamId: m[1] };
}
