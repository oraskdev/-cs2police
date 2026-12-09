import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { moderate } from "@/lib/feedback";
import { BODY_MAX, FEEDBACK_STATUSES, STAFF_NOTE_MAX, TITLE_MAX } from "@/lib/feedback-shared";

const S = z.object({
  status: z.enum(FEEDBACK_STATUSES),
  title: z.string().max(TITLE_MAX * 2).optional(),
  body: z.string().max(BODY_MAX * 2).optional(),
  staffNote: z.string().max(STAFF_NOTE_MAX * 2).optional().nullable(),
  reason: z.string().max(500).optional(),
});

/** Approve, schedule, ship, decline or mark a suggestion as spam (optionally fixing its wording). Audited. */
export const POST = adminRoute<{ id: string }>("feedback.moderate", async (ctx) => {
  const b = await body(ctx.req, S);
  const u = await moderate({ id: ctx.auth.user.id, log: ctx.log }, ctx.params.id, {
    status: b.status,
    title: b.title?.trim() ? b.title : undefined,
    body: b.body?.trim() ? b.body : undefined,
    staffNote: b.staffNote,
    reason: b.reason,
  });
  return json({ ok: true, status: u.status });
});
