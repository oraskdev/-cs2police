import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorFromAuth } from "@/lib/admin/users";
import { replyToTicket } from "@/lib/admin/support";

/** Staff reply on a ticket. The response carries the real email delivery status (SENT / SKIPPED / FAILED). */
export const POST = adminRoute<{ id: string }>("support.reply", async ({ auth, params, req }) => {
  const b = await body(req, z.object({ body: z.string().min(5).max(5000) }));
  return json({ ok: true, result: await replyToTicket(await actorFromAuth(auth), params.id, b.body) });
});
