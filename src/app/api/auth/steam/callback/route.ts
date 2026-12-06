import { NextResponse, type NextRequest } from "next/server";
import { readStateCookie, verifyAssertion } from "@/lib/steam/openid";
import { createSession, HttpError } from "@/lib/session";
import { upsertUserFromSteam } from "@/lib/users";
import { env } from "@/lib/env";
import { countryFromHeaders } from "@/lib/analytics";
import { logError } from "@/lib/usage";

function back(path: string) {
  const res = NextResponse.redirect(`${env.origin}${path}`, 302);
  res.cookies.delete("cs2p_oid");
  res.cookies.delete("cs2p_acq");
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function GET(req: NextRequest) {
  const st = readStateCookie(req.cookies.get("cs2p_oid")?.value);
  if (!st) return back("/signin?error=expired");
  const r = await verifyAssertion(req.nextUrl.searchParams, st.state);
  if (!r.ok) {
    if (r.error !== "cancelled") void logError("auth", `openid rejected: ${r.error}`);
    return back(`/signin?error=${r.error === "cancelled" ? "cancelled" : "failed"}`);
  }
  try {
    const [ch, us, um, uc] = (req.cookies.get("cs2p_acq")?.value ?? "").split("|");
    const user = await upsertUserFromSteam(r.steamId, { channel: ch || undefined, utmSource: us || undefined, utmMedium: um || undefined, utmCampaign: uc || undefined, country: countryFromHeaders(req.headers) ?? undefined });
    await createSession(user);
    const dest = user.role !== "USER" && st.next.startsWith("/admin") ? st.next : st.next;
    return back(dest);
  } catch (e) {
    if (e instanceof HttpError) return back(`/signin?error=${e.code ?? "failed"}`);
    void logError("auth", e instanceof Error ? e.message : String(e));
    return back("/signin?error=failed");
  }
}
