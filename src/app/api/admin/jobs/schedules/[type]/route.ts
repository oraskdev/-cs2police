import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { runScheduleNow, updateSchedule } from "@/lib/admin/ops";

const S = z.object({ enabled: z.boolean().optional(), intervalSec: z.number().optional() });

export const PATCH = adminRoute<{ type: string }>("jobs.manage", async ({ auth, params, req, log }) => {
  const b = await body(req, S);
  const s = await updateSchedule(decodeURIComponent(params.type), b, actorOf(auth, log));
  return json({ type: s.type, enabled: s.enabled, intervalSec: s.intervalSec, nextRunAt: s.nextRunAt });
});

/** Run now: enqueues one job; at most one manual run per schedule per minute. */
export const POST = adminRoute<{ type: string }>("jobs.manage", async ({ auth, params, log }) => {
  return json(await runScheduleNow(decodeURIComponent(params.type), actorOf(auth, log)));
});
