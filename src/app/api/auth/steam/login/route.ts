import { NextResponse, type NextRequest } from "next/server";
import { buildLoginRedirect } from "@/lib/steam/openid";
import { cookieOptions } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`login:${ipHash(ip)}`, 20, 600);
  if (!rl.ok) return new NextResponse("Too many sign-in attempts. Try again in a few minutes.", { status: 429 });
  const sp = req.nextUrl.searchParams;
  const { url, stateCookie } = buildLoginRedirect(sp.get("next") ?? "/dashboard");
  const res = NextResponse.redirect(url, 302);
  res.cookies.set("cs2p_oid", stateCookie, cookieOptions(600));
  // First-touch attribution passed explicitly by the client (no tracking cookie involved).
  const acq = [sp.get("ch"), sp.get("us"), sp.get("um"), sp.get("uc")].map((v) => (v ?? "").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 40)).join("|");
  if (acq.replace(/\|/g, "")) res.cookies.set("cs2p_acq", acq, cookieOptions(600));
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
