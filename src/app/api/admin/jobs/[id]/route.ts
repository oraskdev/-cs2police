import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { discardJob, retryJob } from "@/lib/admin/ops";

export const POST = adminRoute<{ id: string }>("jobs.manage", async ({ auth, params, req, log }) => {
  const b = await body(req, z.object({ action: z.enum(["retry", "discard"]), reason: z.string().max(500).optional() }));
  const j = b.action === "retry" ? await retryJob(params.id, actorOf(auth, log)) : await discardJob(params.id, actorOf(auth, log), b.reason?.trim() || undefined);
  return json({ id: j.id, status: j.status });
});
