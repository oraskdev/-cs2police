import { json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { retryPaymentEvent } from "@/lib/admin/finance";

/** Replay-safe retry: re-asks the provider for the payment's current state (same path as the order re-check). */
export const POST = adminRoute<{ id: string }>("finance.manage", async (ctx) => json(await retryPaymentEvent(ctx.params.id, actorOf(ctx))));
