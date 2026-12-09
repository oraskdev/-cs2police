import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute, requireReason } from "@/lib/admin";
import { removeRatingAsStaff } from "@/lib/feedback";

/** Remove one user's rating of a tool (rating abuse). Reason required; audited. */
export const POST = adminRoute("feedback.moderate", async (ctx) => {
  const b = await body(ctx.req, z.object({ toolSlug: z.string().regex(/^[a-z0-9-]{1,80}$/), userId: z.string().min(1).max(40), reason: z.string().max(500).optional() }));
  await removeRatingAsStaff({ id: ctx.auth.user.id, log: ctx.log }, b.toolSlug, b.userId, requireReason(b.reason));
  return json({ ok: true });
});
