import { body, json, route } from "@/lib/http";
import { HttpError, getAuth, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { FOLLOW_INPUT, followedIds, setFollow } from "@/lib/esports/follows";

/** The signed-in user's followed team and tournament ids. Signed-out visitors get empty lists (no error). */
export const GET = route(async () => {
  const a = await getAuth();
  if (!a) return json({ signedIn: false, teams: [], tournaments: [] });
  return json({ signedIn: true, ...(await followedIds(a.user.id)) });
});

/** Follow or unfollow one stored team or tournament. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  if (!(await rateLimit(`follow:${user.id}`, 120, 3600)).ok) throw new HttpError(429, "Too many changes. Try again later.", "rate_limited");
  const { kind, id, follow } = await body(req, FOLLOW_INPUT);
  const following = await setFollow(user.id, kind, id, follow);
  return json({ kind, id, following, ...(await followedIds(user.id)) });
});
