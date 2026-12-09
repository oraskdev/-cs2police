import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { deleteTeam, getTeam, updateTeam } from "@/lib/community/teams";

/** Private team dashboard. 404 for anyone who is not a member. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  return json(await getTeam(user.id, id));
});

/** PATCH { name?, tag?, favoriteMaps? } (owner or captain). */
export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await updateTeam(user.id, id, raw));
});

/** DELETE: owner only; removes the team and everything in it. */
export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteTeam(user.id, id);
  return json({ ok: true });
});
