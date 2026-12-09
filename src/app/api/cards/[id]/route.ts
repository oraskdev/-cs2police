import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { revokeShare } from "@/lib/cards/server";

/** Revoke one of your share links. The page and image stop working immediately. */
export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  return json(await revokeShare(user.id, id));
});
