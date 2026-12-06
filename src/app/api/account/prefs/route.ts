import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { PREFS_SCHEMA, readPrefs, setPrefs } from "@/lib/account";

export const GET = route(async () => {
  const { user } = await requireUser();
  return json({ prefs: readPrefs(user.notifyPrefs) });
});

/** All notification preferences are opt-in and default to off. */
export const PUT = route(async (req) => {
  const { user } = await requireUser();
  const prefs = await body(req, PREFS_SCHEMA);
  return json({ prefs: await setPrefs(user.id, prefs) });
});
