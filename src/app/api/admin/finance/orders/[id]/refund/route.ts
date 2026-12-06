import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { cancelRefundRequest, recordRefundCompleted, requestRefund } from "@/lib/admin/finance";

const S = z.object({ action: z.enum(["request", "cancel", "complete"]), reason: z.string().max(500) });

/**
 * Refund workflow. `request` and `cancel` only move the internal workflow marker.
 * `complete` is refused unless the provider's API reports the payment as refunded.
 */
export const POST = adminRoute<{ id: string }>("finance.manage", async (ctx) => {
  const b = await body(ctx.req, S);
  const actor = actorOf(ctx);
  if (b.action === "request") {
    const r = await requestRefund(ctx.params.id, actor, b.reason);
    return json({ ok: true, status: r.order.status, ticket: r.ticketRef });
  }
  const o = b.action === "cancel" ? await cancelRefundRequest(ctx.params.id, actor, b.reason) : await recordRefundCompleted(ctx.params.id, actor, b.reason);
  return json({ ok: true, status: o.status });
});
