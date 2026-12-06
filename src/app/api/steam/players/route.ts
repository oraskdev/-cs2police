import { NextResponse } from "next/server";
import { playerCount, playerHistory } from "@/lib/metrics";

export async function GET() {
  const [now, history] = await Promise.all([playerCount(), playerHistory(48)]);
  return NextResponse.json({ available: !!now, players: now?.value ?? null, ts: now?.ts ?? null, history, source: "Steam Web API ISteamUserStats/GetNumberOfCurrentPlayers (appid 730)" }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=120", "X-Robots-Tag": "noindex" } });
}
