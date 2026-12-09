import { json, route } from "@/lib/http";
import { getAuth, HttpError, requireUser } from "@/lib/session";
import { deleteTournament, getTournament, updateTournament } from "@/lib/tournaments/service";

/** 404 unless the viewer is the organizer, staff, a participant, invited, or the tournament is public. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const a = await getAuth();
  return json(await getTournament(a?.user ?? null, id));
});

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await updateTournament(user, id, raw));
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user } = await requireUser();
  await deleteTournament(user, id);
  return json({ ok: true });
});
