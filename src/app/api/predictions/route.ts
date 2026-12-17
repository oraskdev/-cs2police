import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { body, json, route } from "@/lib/http";
import { requireMember } from "@/lib/session";
import { passes } from "@/lib/predictions/plan";
import { unlock } from "@/lib/predictions/access";
import { predictionOrder } from "@/lib/payments/orders";

const input = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("unlock"),
      matchId: z.number().int().positive().max(2147483647),
      locale: z.enum(LOCALES),
    })
    .strict(),
  z
    .object({ action: z.literal("invoice"), plan: z.enum(["premium", "ultimate"]), acceptTerms: z.literal(true) })
    .strict(),
]);

export const POST = route(async (req) => {
  const { user } = await requireMember();
  const data = await body(req, input);
  if (data.action === "invoice") {
    const order = await predictionOrder(user, passes[data.plan]);
    return json({
      url: order.status === "INVOICED" && order.invoiceUrl ? order.invoiceUrl : "/checkout/" + order.publicId,
    });
  }
  await unlock(user.id, data.matchId, data.locale);
  return json({ ok: true });
});
