import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { fulfillReward, revealRewardTrade, setEnrollment } from "@/lib/name-rewards";

const member = z.number().int().positive();
export const POST = adminRoute("finance.manage", async ({ auth, req }) => {
  const data = await body(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("enrollment"), open: z.boolean() }),
    z.object({ action: z.literal("trade"), number: member }),
    z.object({ action: z.literal("deliver"), number: member, offerId: z.string().regex(/^[1-9][0-9]{0,19}$/), skin: z.string().trim().min(1).max(160), steamPriceCents: z.number().int().positive().max(2147483647), priceDate: z.iso.date() }),
  ]));
  if (data.action === "trade") return json({ url: await revealRewardTrade(auth.user, data.number) });
  if (data.action === "enrollment") await setEnrollment(auth.user, data.open);
  else await fulfillReward(auth.user, data.number, { offerId: data.offerId, skin: data.skin, steamPriceCents: data.steamPriceCents, priceDate: data.priceDate });
  return json({ ok: true });
});
