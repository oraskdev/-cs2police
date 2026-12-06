import { json, route } from "@/lib/http";
import { requireUser, revokeUserSessions } from "@/lib/session";
import { listSessions } from "@/lib/account";

export const GET = route(async () => {
  const { user, session } = await requireUser();
  return json({ sessions: await listSessions(user.id, session.id) });
});

/** "Sign out everywhere else": revokes every other session of the signed-in user, keeping the current one. */
export const DELETE = route(async () => {
  const { user, session } = await requireUser();
  const revoked = await revokeUserSessions(user.id, "signed out everywhere by user", session.id);
  return json({ ok: true, revoked });
});
