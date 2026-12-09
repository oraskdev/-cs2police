import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { sendContact } from "@/lib/community/finder";

const S = z.object({ listingId: z.string().min(1).max(40), message: z.string().max(2000) }).strict();

/** POST { listingId, message }: a private contact request. The recipient's contact details are never returned here. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json(await sendContact(user.id, b.listingId, b.message), 201);
});
