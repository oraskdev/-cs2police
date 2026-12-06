import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorFromAuth, resetTwoFactor } from "@/lib/admin/users";

/** Clear a staff member's second factor and end their sessions (OWNER only, re-auth; never self). */
export const POST = adminRoute<{ id: string }>("staff.manage", async ({ auth, params, req }) => {
  const b = await body(req, z.object({ reason: z.string().max(500) }));
  return json({ ok: true, result: await resetTwoFactor(await actorFromAuth(auth), params.id, b.reason) });
});
