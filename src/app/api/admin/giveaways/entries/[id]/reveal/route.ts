import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { revealContact } from "@/lib/giveaway";
import { actorOf } from "../../../shared";

/** Explicit reveal of one entrant's email and trade link: giveaway.manage, fresh authenticator check, reason, audit record. */
export const POST = adminRoute<{ id: string }>("giveaway.manage", async ({ auth, params, req }) => {
  const { reason } = await body(req, z.object({ reason: z.string().max(500).optional() }));
  return json({ contact: await revealContact(await actorOf(auth), params.id, reason ?? "") });
});
