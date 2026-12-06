import { json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { reconcileOrder } from "@/lib/admin/finance";

/** Asks the provider for the payment's live state; fulfils only if the provider says finished and everything matches. */
export const POST = adminRoute<{ id: string }>("finance.manage", async (ctx) => json(await reconcileOrder(ctx.params.id, actorOf(ctx))));
