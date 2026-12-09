import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { db } from "@/lib/db";
import { enqueue } from "@/lib/jobs/queue";

const SCHEMA = z.discriminatedUnion("op", [
  z.object({ op: z.literal("run") }),
  z.object({ op: z.literal("status"), id: z.string().min(1).max(40), status: z.enum(["OPEN", "DONE", "DISMISSED"]) }),
]);

/** SEO autopilot controls: queue a full run, or mark an action done / dismissed / open again. Same-origin + RBAC + audit. */
export const POST = adminRoute("jobs.manage", async (ctx) => {
  const b = await body(ctx.req, SCHEMA);
  if (b.op === "run") {
    const minute = new Date().toISOString().slice(0, 16);
    const t = Date.now();
    const jobs = [
      await enqueue("seo.inspect", { limit: 60 }, { idempotencyKey: `seo.inspect:manual:${minute}`, runAt: new Date(t), maxAttempts: 1 }),
      await enqueue("seo.audit", {}, { idempotencyKey: `seo.audit:manual:${minute}`, runAt: new Date(t + 1000), maxAttempts: 1 }),
      await enqueue("seo.autopilot", {}, { idempotencyKey: `seo.autopilot:manual:${minute}`, runAt: new Date(t + 2000), maxAttempts: 1 }),
    ];
    await ctx.log({ action: "seo.autopilot_run", subjectType: "Job", subjectId: "seo.autopilot", reason: "manual run from SEO autopilot page" });
    return json({ ok: true, message: jobs.some(Boolean) ? "Queued: Google inspection (up to 60 URLs within today's quota), live audit, then the action list. It takes a few minutes; refresh this page afterwards." : "A run was already queued this minute." });
  }
  const a = await db.seoAction.findUnique({ where: { id: b.id } });
  if (!a || a.auto) return json({ ok: false, error: "Action not found." }, 404);
  await db.seoAction.update({ where: { id: a.id }, data: { status: b.status, resolvedAt: b.status === "OPEN" ? null : new Date() } });
  await ctx.log({ action: "seo.action_status", subjectType: "SeoAction", subjectId: a.id, before: { status: a.status }, after: { status: b.status }, reason: a.key });
  return json({ ok: true, message: b.status === "DONE" ? "Marked done. If the problem is still detected in 14 days it reopens." : b.status === "DISMISSED" ? "Dismissed. It will not reopen." : "Reopened." });
});
