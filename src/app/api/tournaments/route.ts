import { json, route } from "@/lib/http";
import { getAuth, HttpError, requireUser } from "@/lib/session";
import { createTournament, listTournaments } from "@/lib/tournaments/service";

/** Tournaments the viewer organizes, plays in or is invited to, plus public ones. */
export const GET = route(async () => {
  const a = await getAuth();
  return json(await listTournaments(a?.user ?? null));
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await createTournament(user, raw), 201);
});
