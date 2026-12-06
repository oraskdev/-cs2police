import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { grantOrderEntitlement, revokeOrderEntitlement } from "@/lib/admin/finance";

const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("grant"), reason: z.string().max(500) }),
  z.object({ action: z.literal("revoke"), entitlementId: z.string().min(1).max(40), reason: z.string().max(500) }),
]);

/** Grant / revoke the Enhanced Report entitlement for the order's user (reason required; audited by the payments library). */
export const POST = adminRoute<{ id: string }>("finance.manage", async (ctx) => {
  const b = await body(ctx.req, S);
  const e = b.action === "grant" ? await grantOrderEntitlement(ctx.params.id, actorOf(ctx), b.reason) : await revokeOrderEntitlement(ctx.params.id, b.entitlementId, actorOf(ctx), b.reason);
  return json({ ok: true, entitlementId: e.id });
});
