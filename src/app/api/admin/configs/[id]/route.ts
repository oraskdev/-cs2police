import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { moderate } from "@/lib/config-library/server";

const S = z.object({ action: z.enum(["approve", "reject", "remove"]), reason: z.string().max(1000).optional() });

/** Approve, reject or unpublish (remove) a community library config. Reject/remove need a reason the creator sees. Audited. */
export const POST = adminRoute<{ id: string }>("feedback.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const u = await moderate({ id: ctx.auth.user.id, log: ctx.log }, ctx.params.id, b.action, b.reason);
  return json({ ok: true, status: u.status });
});
