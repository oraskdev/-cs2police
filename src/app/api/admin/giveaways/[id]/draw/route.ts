import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { drawWinners } from "@/lib/giveaway";
import { actorOf, refreshPublic } from "../../shared";

/** Draws the winners once. Fails with 503 and draws nothing when Steam display names cannot be re-checked. */
export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { reason } = await body(req, z.object({ reason: z.string().max(500).optional() }));
  const result = await drawWinners(await actorOf(auth), params.id, reason ?? "");
  refreshPublic();
  return json({ ok: true, result });
});
