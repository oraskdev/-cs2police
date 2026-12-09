import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { matchAction } from "@/lib/tournaments/service";

/** POST { action: report | confirm | dispute | set | reset, ... }: manual score entry and confirmation. */
export const POST = route<{ id: string; matchId: string }>(async (req, { id, matchId }) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await matchAction(user, id, matchId, raw));
});
