import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { resolveReport } from "@/lib/config-library/server";

const S = z.object({ action: z.enum(["resolve", "dismiss"]), reason: z.string().max(1000).optional() });

/** Close a user's abuse report about a library config. Audited. */
export const POST = adminRoute<{ id: string }>("feedback.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const u = await resolveReport({ id: ctx.auth.user.id, log: ctx.log }, ctx.params.id, b.action, b.reason);
  return json({ ok: true, status: u.status });
});
