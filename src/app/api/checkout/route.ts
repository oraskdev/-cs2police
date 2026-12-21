import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { checkoutOptions, createOrder } from "@/lib/payments/orders";

export const GET = route(async () => {
  await requireUser();
  const o = await checkoutOptions();
  return json({ enabled: o.enabled, reason: o.reason, priceUsd: (o.priceCents / 100).toFixed(2), currencies: o.currencies.map((c) => ({ currency: c.currency, available: c.ok })) });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, z.object({ case: z.string().regex(/^CSP-[A-Z0-9]{6,16}$/), acceptTerms: z.literal(true), priceCents: z.number().int().positive(), days: z.number().int().positive() }));
  const order = await createOrder(user, b.case, b);
  return json({ order: order.publicId, invoiceUrl: order.invoiceUrl }, 201);
});
