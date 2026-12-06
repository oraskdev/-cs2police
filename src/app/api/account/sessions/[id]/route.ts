import { cookies } from "next/headers";
import { json, route } from "@/lib/http";
import { requireUser, SESSION_COOKIE } from "@/lib/session";
import { revokeSession } from "@/lib/account";

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const { user, session } = await requireUser();
  await revokeSession(user.id, id); // 404 unless the session belongs to this user
  const current = id === session.id;
  if (current) (await cookies()).delete(SESSION_COOKIE);
  return json({ ok: true, signedOut: current });
});
