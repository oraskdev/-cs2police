import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { memberAction } from "@/lib/community/teams";

/** POST { action: invite_link | invite_user | revoke_invite | promote | demote | remove | transfer | leave, ... }. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await memberAction(user.id, id, raw));
});
