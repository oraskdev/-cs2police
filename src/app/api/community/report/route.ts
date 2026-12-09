import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { reportCommunity } from "@/lib/community/moderation";

/** POST { kind: listing|contact|team|tournament, id, reason, message }: goes to the staff abuse queue. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  return json(await reportCommunity(user, raw), 201);
});
