import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { resetPassword } from "@/lib/superadmin";

export const POST = route(async (req) => {
  const b = await body(req, z.object({ token: z.string().min(20).max(128), password: z.string().min(1).max(200) }));
  await resetPassword(b.token, b.password);
  return json({ ok: true });
});
