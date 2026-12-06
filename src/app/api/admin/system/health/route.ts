import { adminRoute } from "@/lib/admin";
import { json } from "@/lib/http";
import { env } from "@/lib/env";
import { dbPing, workerHeartbeat } from "@/lib/admin/ops";

/** Machine-readable health summary for staff (no secrets, no row data). */
export const GET = adminRoute("system.read", async () => {
  const [db, hb] = await Promise.all([dbPing(), workerHeartbeat().catch(() => null)]);
  return json({ ok: db.ok && !!hb && !hb.stale, db, worker: hb ? { ageSec: hb.ageSec, stale: hb.stale } : null, uptimeSec: Math.round(process.uptime()), commit: env.commit, at: new Date().toISOString() }, db.ok ? 200 : 503);
});
