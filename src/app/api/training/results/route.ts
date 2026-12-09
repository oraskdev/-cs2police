import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { getSummary, saveResult } from "@/lib/training/server";

/** Save one training result for the signed-in user. Same-origin only (route() checks Origin), rate limited, plausibility-checked. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new HttpError(400, "Invalid JSON body.", "bad_json"); }
  const r = await saveResult(user, raw);
  return json({ result: r.record, newAchievements: r.newAchievements }, 201);
});

/** The signed-in user's own training history, achievements and settings. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json(await getSummary(user.id));
});
