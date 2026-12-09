import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { register } from "@/lib/tournaments/service";

/** POST { token?, teamId? }: register yourself or a team you captain, by invite link or open public registration. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await register(user, id, raw), 201);
});
