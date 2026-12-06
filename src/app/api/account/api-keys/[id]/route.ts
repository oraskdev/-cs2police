import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { revokeApiKey } from "@/lib/apikeys";

/** Revoke one of your own keys. It stops working immediately. Someone else's key id answers 404. */
export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await revokeApiKey(user.id, id);
  return json({ ok: true });
});
