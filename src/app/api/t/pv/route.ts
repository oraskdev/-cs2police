import { z } from "zod";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { visitorHash } from "@/lib/crypto";
import { aiReferrer, cleanPath, countryFromHeaders, deviceFromWidth, isBotUa, refHost } from "@/lib/analytics";
import { flag } from "@/lib/settings";
import { getAuth } from "@/lib/session";

const S = z.object({ path: z.string().max(300), ref: z.string().max(500).optional(), us: z.string().max(60).optional(), um: z.string().max(60).optional(), uc: z.string().max(80).optional(), w: z.number().int().min(0).max(10000).optional(), l: z.string().max(20).optional() });

export async function POST(req: NextRequest) {
  try {
    if (!(await flag("flag.analytics"))) return new Response(null, { status: 204 });
    // Respect browser-level opt-out signals.
    if (req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return new Response(null, { status: 204 });
    const b = S.parse(await req.json());
    const ua = req.headers.get("user-agent") ?? "";
    const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
    const host = refHost(b.ref ?? "", env.origin);
    const auth = await getAuth().catch(() => null);
    await db.pageView.create({
      data: {
        path: cleanPath(b.path),
        referrerHost: host,
        utmSource: b.us || null,
        utmMedium: b.um || null,
        utmCampaign: b.uc || null,
        device: deviceFromWidth(b.w, ua),
        locale: (b.l ?? "").slice(0, 5) || null,
        country: countryFromHeaders(req.headers),
        visitorHash: visitorHash(ip, ua),
        isBot: isBotUa(ua),
        isStaff: !!auth && auth.user.role !== "USER",
        aiReferrer: aiReferrer(host, b.us),
        userId: auth?.user.id ?? null,
      },
    });
  } catch {}
  return new Response(null, { status: 204 });
}
