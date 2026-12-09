import { NextResponse } from "next/server";
import { calendarData } from "@/lib/esports/data";

/** Cached tournament calendar (database only, never the provider). Used by the tournament calendar tool. */
export async function GET() {
  const d = await calendarData().catch(() => null);
  const headers = { "Cache-Control": "public, max-age=120, s-maxage=300", "X-Robots-Tag": "noindex" };
  if (!d) return NextResponse.json({ available: false, running: [], upcoming: [], finished: [] }, { headers });
  return NextResponse.json({
    available: d.hasAnyData,
    lastRefreshed: d.status.lastSuccessAt,
    running: d.running,
    upcoming: d.upcoming,
    finished: d.finished,
    source: "PandaScore (https://pandascore.co/)",
  }, { headers });
}
