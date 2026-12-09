import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { OverrideError, applyOverride, proposeOverride, publishNow, rejectOverride, rollbackOverride } from "@/lib/seo-overrides";

const id = z.string().min(1).max(40);
const SCHEMA = z.discriminatedUnion("op", [
  z.object({ op: z.literal("propose"), path: z.string().min(1).max(300), title: z.string().max(200), description: z.string().max(400), actionId: id.optional(), apply: z.boolean().optional() }),
  z.object({ op: z.literal("apply"), id }),
  z.object({ op: z.literal("rollback"), id, reason: z.string().trim().min(3).max(500) }),
  z.object({ op: z.literal("reject"), id, reason: z.string().trim().max(500).optional() }),
  z.object({ op: z.literal("publish") }),
]);

/** Reviewed SEO title/description changes: propose, apply, roll back, reject, publish. Same-origin + RBAC + audit. */
export const POST = adminRoute("content.publish", async (ctx) => {
  const b = await body(ctx.req, SCHEMA);
  try {
    if (b.op === "propose") {
      const o = await proposeOverride({ path: b.path, title: b.title, description: b.description, source: b.actionId ? "ai" : "manual", actionId: b.actionId, createdBy: ctx.auth.user.id });
      await ctx.log({ action: "seo.change_propose", subjectType: "SeoOverride", subjectId: o.id, before: { title: o.prevTitle, description: o.prevDescription }, after: { title: o.title, description: o.description }, reason: o.path });
      if (b.apply) {
        await applyOverride(o.id, ctx.auth.user.id);
        await ctx.log({ action: "seo.change_apply", subjectType: "SeoOverride", subjectId: o.id, reason: o.path });
        return json({ ok: true, message: "Passed the quality gate and applied. It goes live with the next deploy." });
      }
      return json({ ok: true, message: "Passed the quality gate; saved as a proposal." });
    }
    if (b.op === "apply") {
      const o = await applyOverride(b.id, ctx.auth.user.id);
      await ctx.log({ action: "seo.change_apply", subjectType: "SeoOverride", subjectId: o.id, reason: o.path });
      return json({ ok: true, message: "Applied. It goes live with the next deploy; the autopilot confirms it on the live page." });
    }
    if (b.op === "rollback") {
      const o = await rollbackOverride(b.id, `Rolled back by an admin: ${b.reason}`);
      await ctx.log({ action: "seo.change_rollback", subjectType: "SeoOverride", subjectId: o.id, reason: b.reason });
      return json({ ok: true, message: "Rolled back. The previous title returns with the next deploy." });
    }
    if (b.op === "reject") {
      const o = await rejectOverride(b.id, b.reason || "Rejected by an admin.");
      await ctx.log({ action: "seo.change_reject", subjectType: "SeoOverride", subjectId: o.id, reason: b.reason });
      return json({ ok: true, message: "Rejected. It stays in the history." });
    }
    const r = await publishNow();
    await ctx.log({ action: "seo.change_publish", subjectType: "Deploy", subjectId: "render", reason: r.detail });
    return json({ ok: r.triggered, message: r.detail, ...(r.triggered ? {} : { error: r.detail }) }, r.triggered ? 200 : 409);
  } catch (e) {
    if (e instanceof OverrideError) return json({ ok: false, error: e.message }, 422);
    throw e;
  }
});

