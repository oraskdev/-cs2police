import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { disqualifyEntry } from "@/lib/giveaway";
import { actorOf, refreshPublic } from "../../../shared";

export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { reason } = await body(req, z.object({ reason: z.string().max(500).optional() }));
  await disqualifyEntry(await actorOf(auth), params.id, reason ?? "");
  refreshPublic();
  return json({ ok: true });
});
