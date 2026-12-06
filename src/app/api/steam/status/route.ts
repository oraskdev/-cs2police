import { NextResponse } from "next/server";
import { serverStatus } from "@/lib/metrics";

export async function GET() {
  const s = await serverStatus();
  return NextResponse.json({ available: !!s, status: s?.value ?? null, ts: s?.ts ?? null, source: "Steam Web API ICSGOServers_730/GetGameServersStatus" }, { headers: { "Cache-Control": "public, max-age=30, s-maxage=60", "X-Robots-Tag": "noindex" } });
}
