import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { entryAction } from "@/lib/tournaments/service";

/** POST { action: add_named | add_team | invite_user | invite_link | respond | remove | seed, ... }. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await entryAction(user, id, raw));
});
