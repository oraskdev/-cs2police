import { adminRoute } from "@/lib/admin";
import { json } from "@/lib/http";
import { REALTIME_WINDOW_MIN, realtimeVisitors } from "@/lib/admin/analytics";

/** Distinct visitor hashes with a page view in the last 5 minutes (bots and staff excluded unless asked). */
export const GET = adminRoute("analytics.read", async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const now = new Date();
  const visitors = await realtimeVisitors({ includeBots: sp.get("bots") === "1", includeStaff: sp.get("staff") === "1" }, now);
  return json({ visitors, windowMin: REALTIME_WINDOW_MIN, at: now.toISOString() });
});
