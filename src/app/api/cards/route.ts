import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { createShare, listShares } from "@/lib/cards/server";
import { CARD_KINDS } from "@/lib/cards/types";

const S = z.object({
  kind: z.enum(CARD_KINDS),
  ref: z.string().max(80).nullable().optional(),
  showName: z.boolean().optional(),
  showSteamId: z.boolean().optional(),
}).strict();

export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ cards: await listShares(user.id) });
});

/** Create a share link for a card of your own data. Returns the unguessable token. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json({ card: await createShare(user.id, b.kind, b.ref ?? null, { showName: b.showName, showSteamId: b.showSteamId }) }, 201);
});
