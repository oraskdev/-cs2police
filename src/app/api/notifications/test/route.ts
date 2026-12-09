import { json, route } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { pushConfigured } from "@/lib/notify/prefs";
import { sendPushToUser } from "@/lib/notify/push";

/** Sends a test push to the signed-in user's own devices only. */
export const POST = route(async () => {
  const { user } = await requireUser();
  if (!pushConfigured()) throw new HttpError(503, "Browser push is not available on this server.", "push_unavailable");
  if (!(await rateLimit(`push-test:${user.id}`, 5, 3600)).ok) throw new HttpError(429, "You can send up to five test notifications per hour.", "rate_limited");
  const r = await sendPushToUser(user.id, { title: "CS2Police test notification", body: "Browser notifications work on this device.", url: "/dashboard?tab=notifications", tag: "test" });
  return json(r);
});
