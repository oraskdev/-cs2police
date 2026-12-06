import { z } from "zod";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { cleanPath, isBotUa, refHost } from "@/lib/analytics";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";

export async function POST(req: NextRequest) {
  try {
    const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
    if (isBotUa(req.headers.get("user-agent") ?? "") || !(await rateLimit(`nf:${ipHash(ip)}`, 30, 3600)).ok) return new Response(null, { status: 204 });
    const b = z.object({ path: z.string().max(300), ref: z.string().max(500).optional() }).parse(await req.json());
    await db.errorLog.create({ data: { kind: "404", path: cleanPath(b.path), message: "Not found", meta: { ref: refHost(b.ref ?? "", env.origin) ?? (b.ref?.startsWith(env.origin) ? "internal" : null) } } });
  } catch {}
  return new Response(null, { status: 204 });
}
