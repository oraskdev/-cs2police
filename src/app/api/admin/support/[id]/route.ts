import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorFromAuth } from "@/lib/admin/users";
import { TICKET_STATUSES, updateTicket } from "@/lib/admin/support";

const S = z.object({ status: z.enum(TICKET_STATUSES).optional(), assigneeId: z.string().max(40).nullable().optional() });

/** Change ticket status and/or assignee. */
export const PATCH = adminRoute<{ id: string }>("support.reply", async ({ auth, params, req }) => {
  const b = await body(req, S);
  return json({ ok: true, result: await updateTicket(await actorFromAuth(auth), params.id, b) });
});
