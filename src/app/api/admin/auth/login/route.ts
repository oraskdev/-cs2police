import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { createSession } from "@/lib/session";
import { loginWithPassword } from "@/lib/superadmin";

/** Super-administrator sign-in with email and password. A second factor is still required before any admin page opens. */
export const POST = route(async (req) => {
  const b = await body(req, z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) }));
  const user = await loginWithPassword(b.email, b.password);
  await createSession(user);
  return json({ ok: true, next: user.mustChangePassword ? "/admin/password" : "/admin" });
});
