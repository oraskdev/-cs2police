import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Official Valve posts as fetched (title, date, link). We do not reproduce the post body here. */
export async function GET() {
  const rows = await db.sourceItem.findMany({ where: { feed: "steam_730", state: { not: "IGNORED" } }, orderBy: { publishedAt: "desc" }, take: 60, select: { id: true, title: true, url: true, publishedAt: true, fetchedAt: true, hash: true } }).catch(() => null);
  if (!rows) return NextResponse.json({ available: false, items: [] }, { headers: { "X-Robots-Tag": "noindex" } });
  const linked = await db.contentItem.findMany({ where: { type: "NEWS", status: "PUBLISHED", sourceHash: { in: rows.map((r) => r.hash) } }, select: { slug: true, sourceHash: true } }).catch(() => []);
  const last = rows.reduce<Date | null>((m, r) => (!m || r.fetchedAt > m ? r.fetchedAt : m), null);
  return NextResponse.json({
    available: true,
    lastChecked: last,
    items: rows.map((r) => ({ title: r.title, url: r.url, publishedAt: r.publishedAt, summary: linked.find((l) => l.sourceHash === r.hash)?.slug ?? null, isUpdate: /release notes|update|patch/i.test(r.title) })),
    source: "Steam Web API ISteamNews/GetNewsForApp (appid 730, official announcements feed)",
  }, { headers: { "Cache-Control": "public, max-age=120, s-maxage=300", "X-Robots-Tag": "noindex" } });
}
