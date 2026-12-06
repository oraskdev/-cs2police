import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { flag } from "@/lib/settings";

/** Redirect map for the proxy. Contains only public path→path rules (no private data). */
export async function GET() {
  const rows = await db.redirect.findMany({ take: 5000 }).catch(() => []);
  const map: Record<string, { to: string | null; status: number }> = {};
  for (const r of rows) map[r.fromPath] = { to: r.toPath, status: r.status };
  // Reserved key: tells the proxy that the owner switched maintenance mode on.
  if (await flag("flag.maintenance").catch(() => false)) map["/__maintenance"] = { to: null, status: 503 };
  return NextResponse.json(map, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
