import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { RESPOND_SCHEMA, respondContact } from "@/lib/community/finder";

/** POST { action: "accept", shareSteam, shareDiscord } | { action: "decline" } (recipient) | { action: "withdraw" } (sender). */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  return json(await respondContact(user.id, id, await body(req, RESPOND_SCHEMA)));
});
