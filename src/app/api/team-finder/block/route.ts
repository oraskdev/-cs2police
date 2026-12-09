import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { blockUser, unblock } from "@/lib/community/finder";

const S = z.object({ listingId: z.string().max(40).optional(), requestId: z.string().max(40).optional() }).strict().refine((v) => !!v.listingId !== !!v.requestId, "give listingId or requestId");

/** POST { listingId } or { requestId }: block that player everywhere in community features. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  await blockUser(user.id, await body(req, S));
  return json({ ok: true });
});

/** DELETE ?id=<blockId>: unblock. */
export const DELETE = route(async (req) => {
  const { user } = await requireUser();
  const id = req.nextUrl.searchParams.get("id");
  if (!id || id.length > 40) throw new HttpError(400, "id is required.", "validation");
  await unblock(user.id, id);
  return json({ ok: true });
});
