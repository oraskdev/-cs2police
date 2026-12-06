import { z } from "zod";
import { body, json } from "@/lib/http";
import { adminRoute } from "@/lib/admin";
import { actorOf } from "@/lib/admin/safety";
import { PRICE_MAX_CENTS, PRICE_MIN_CENTS, setEnhancedPrice, setPremiumCheckout } from "@/lib/admin/finance";

const S = z.discriminatedUnion("action", [
  z.object({ action: z.literal("premium"), enabled: z.boolean(), reason: z.string().max(500) }),
  z.object({ action: z.literal("price"), cents: z.number().int().min(PRICE_MIN_CENTS).max(PRICE_MAX_CENTS), reason: z.string().max(500) }),
]);

/** Owner-only premium controls: checkout kill switch and the price of future orders. Audited with before/after. */
export const POST = adminRoute("settings.write", async (ctx) => {
  const b = await body(ctx.req, S);
  if (b.action === "premium") await setPremiumCheckout(b.enabled, actorOf(ctx), b.reason);
  else await setEnhancedPrice(b.cents, actorOf(ctx), b.reason);
  return json({ ok: true });
});
