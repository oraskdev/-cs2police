import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { PREFS_INPUT, readNotificationPrefs, saveNotificationPrefs } from "@/lib/notify/prefs";

/** The signed-in user's own notification preferences (channels, topics, times). Never another user's. */
export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ prefs: await readNotificationPrefs(user.id) });
});

export const PUT = route(async (req) => {
  const { user } = await requireUser();
  const input = await body(req, PREFS_INPUT);
  return json({ prefs: await saveNotificationPrefs(user.id, input) });
});
