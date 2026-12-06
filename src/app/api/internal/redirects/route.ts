import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Redirect map for the proxy. Contains only public path→path rules (no private data). */
export async function GET() {
  const rows = await db.redirect.findMany({ take: 5000 }).catch(() => []);
  const map: Record<string, { to: string | null; status: number }> = {};
  for (const r of rows) map[r.fromPath] = { to: r.toPath, status: r.status };
  return NextResponse.json(map, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
