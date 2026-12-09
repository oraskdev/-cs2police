import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { createItem, kindOf, membership } from "@/lib/community/teams";

/** POST /api/teams/<id>/<notes|events|matches|configs|boards>: adds an item to the team (members only). */
export const POST = route<{ id: string; kind: string }>(async (req, { id, kind }) => {
  const { user } = await requireUser();
  await membership(user.id, id); // 404 before anything else for non-members
  const k = kindOf(kind);
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await createItem(user.id, id, k, raw), 201);
});
