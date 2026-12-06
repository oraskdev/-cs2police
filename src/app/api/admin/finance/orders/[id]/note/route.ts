import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { addReconcileNote, clearReconcileNote } from "@/lib/admin/finance";

const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), note: z.string().min(5).max(1000) }),
  z.object({ action: z.literal("clear"), reason: z.string().max(500) }),
]);

/** Add a reconciliation note, or clear the notes once reconciled (text stays in the audit log). Never changes the status. */
export const POST = adminRoute<{ id: string }>("finance.manage", async (ctx) => {
  const b = await body(ctx.req, S);
  if (b.action === "add") await addReconcileNote(ctx.params.id, actorOf(ctx), b.note);
  else await clearReconcileNote(ctx.params.id, actorOf(ctx), b.reason);
  return json({ ok: true });
});
