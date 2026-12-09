import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { createTeam, listMyTeams } from "@/lib/community/teams";

/** The signed-in user's teams and pending direct invites. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json(await listMyTeams(user.id));
});

/** POST { name, tag? }: creates a team with the caller as owner. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await createTeam(user.id, raw), 201);
});
