import { NextResponse } from "next/server";
import { env } from "@/lib/env";

/** Liveness: the process is up. No dependencies checked. */
export function GET() {
  return NextResponse.json({ status: "ok", commit: env.commit.slice(0, 12), uptimeSec: Math.round(process.uptime()) }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
