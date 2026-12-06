import { z } from "zod";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { visitorHash } from "@/lib/crypto";
import { isBotUa } from "@/lib/analytics";
import { flag } from "@/lib/settings";

const S = z.object({ name: z.string().regex(/^[a-z0-9_.]{2,40}$/), tool: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(), props: z.record(z.string().max(30), z.union([z.string().max(80), z.number(), z.boolean()])).optional() });

export async function POST(req: NextRequest) {
  try {
    if (!(await flag("flag.analytics"))) return new Response(null, { status: 204 });
    if (req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return new Response(null, { status: 204 });
    const ua = req.headers.get("user-agent") ?? "";
    if (isBotUa(ua)) return new Response(null, { status: 204 });
    const b = S.parse(await req.json());
    const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
    await db.event.create({ data: { name: b.name, tool: b.tool, props: b.props as never, visitorHash: visitorHash(ip, ua) } });
  } catch {}
  return new Response(null, { status: 204 });
}
