import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requestPasswordReset } from "@/lib/superadmin";

/** Always answers the same, whether or not the address belongs to the administrator. */
export const POST = route(async (req) => {
  const b = await body(req, z.object({ email: z.string().email().max(200) }));
  await requestPasswordReset(b.email);
  return json({ ok: true });
});
