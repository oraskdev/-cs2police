import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { markDelivered } from "@/lib/giveaway";
import { actorOf } from "../../../shared";

export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { note } = await body(req, z.object({ note: z.string().max(300).optional() }));
  await markDelivered(await actorOf(auth), params.id, note);
  return json({ ok: true });
});
