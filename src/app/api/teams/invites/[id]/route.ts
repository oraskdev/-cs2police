import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { respondInvite } from "@/lib/community/teams";

const S = z.object({ accept: z.boolean() }).strict();

/** POST { accept }: answers a direct invite addressed to the caller. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json(await respondInvite(user.id, id, b.accept));
});
