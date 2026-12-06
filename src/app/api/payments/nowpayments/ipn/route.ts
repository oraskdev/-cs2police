import type { NextRequest } from "next/server";
import { handleIpn } from "@/lib/payments/orders";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { logError } from "@/lib/usage";

/** Provider webhook. Authenticated by HMAC signature, not by cookies (so no CSRF check applies). */
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`ipn:${ipHash(ip)}`, 120, 60);
  if (!rl.ok) return new Response("rate limited", { status: 429 });
  const text = await req.text();
  if (text.length > 20_000) return new Response("too large", { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(text); } catch { return new Response("bad json", { status: 400 }); }
  try {
    const r = await handleIpn(payload, req.headers.get("x-nowpayments-sig"));
    return new Response(r.result, { status: r.http, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    void logError("payments", e instanceof Error ? e.message : String(e), "/api/payments/nowpayments/ipn");
    // 500 lets the provider retry; processing is idempotent.
    return new Response("error", { status: 500 });
  }
}
