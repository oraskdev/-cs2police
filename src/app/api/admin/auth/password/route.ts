import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { changePassword } from "@/lib/superadmin";

/** Change the signed-in administrator's password. Every other session of the account is ended. */
export const POST = route(async (req) => {
  const a = await requireUser();
  const b = await body(req, z.object({ current: z.string().min(1).max(200), next: z.string().min(1).max(200) }));
  await changePassword(a.user, b.current, b.next, a.session.id);
  return json({ ok: true });
});
