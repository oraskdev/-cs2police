import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { verifyEmailToken } from "@/lib/account";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";

/**
 * Target of the emailed verification link. The single-use, hashed, 24-hour token is the credential,
 * so this works even if the link is opened in a browser that is not signed in.
 */
export async function GET(req: NextRequest) {
  const to = (q: string) => NextResponse.redirect(`${env.origin}/dashboard?tab=settings&email=${q}`, { status: 303, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } });
  try {
    const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
    const rl = await rateLimit(`email-verify-open:${ipHash(ip)}`, 30, 3600);
    if (!rl.ok) return to("invalid");
    const userId = await verifyEmailToken(req.nextUrl.searchParams.get("token") ?? "");
    return to(userId ? "verified" : "invalid");
  } catch {
    return to("invalid");
  }
}
