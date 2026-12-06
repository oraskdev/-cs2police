import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorFromAuth, bulkApply, bulkPreview, BULK_ACTIONS, BULK_LIMIT } from "@/lib/admin/users";

const S = z.object({
  action: z.enum(BULK_ACTIONS),
  ids: z.array(z.string().min(1).max(40)).min(1).max(BULK_LIMIT, `A bulk action can target at most ${BULK_LIMIT} users at a time.`),
  preview: z.boolean().optional(),
  reason: z.string().max(500).optional(),
  subject: z.string().max(150).optional(),
  body: z.string().max(4000).optional(),
});

/** Bulk user action. `preview: true` only lists who would be affected / skipped; nothing changes until confirmed with a reason. */
export const POST = adminRoute("users.bulk", async ({ auth, req }) => {
  const b = await body(req, S);
  const actor = await actorFromAuth(auth);
  if (b.preview) return json({ ok: true, preview: await bulkPreview(actor, b.action, b.ids) });
  return json({ ok: true, result: await bulkApply(actor, b.action, b.ids, b.reason ?? "", b.action === "notice" ? { subject: b.subject ?? "", body: b.body ?? "" } : undefined) });
});
