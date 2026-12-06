import { z } from "zod";
import { adminRoute, requireReason } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { setJobsPaused } from "@/lib/admin/ops";

/** Global pause / resume for the worker (setting `flag.jobs_paused`). Guarded by `jobs.manage`; reason required. */
export const POST = adminRoute("jobs.manage", async ({ auth, req, log }) => {
  const b = await body(req, z.object({ paused: z.boolean(), reason: z.string().optional() }));
  const paused = await setJobsPaused(b.paused, actorOf(auth, log), requireReason(b.reason));
  return json({ paused });
});
