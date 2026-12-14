import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { redrawOne } from "@/lib/giveaway";
import { actorOf, refreshPublic } from "../../shared";

/** Replaces one winner (disqualified or unresponsive) with one newly drawn entry. */
export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const b = await body(req, z.object({ entryId: z.string().min(1).max(64), expired: z.boolean().optional(), reason: z.string().max(500).optional() }));
  const result = await redrawOne(await actorOf(auth), params.id, b.entryId, b.reason ?? "", b.expired);
  refreshPublic();
  return json({ ok: true, result });
});
