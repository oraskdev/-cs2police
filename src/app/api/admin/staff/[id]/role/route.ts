import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { actorFromAuth, assignRole, ROLES } from "@/lib/admin/users";

const S = z.object({ role: z.enum(ROLES as [string, ...string[]]), reason: z.string().max(500) });

/** Change a staff member's role or demote to USER (OWNER only, re-auth; never self, never the last OWNER). */
export const POST = adminRoute<{ id: string }>("staff.manage", async ({ auth, params, req }) => {
  const b = await body(req, S);
  return json({ ok: true, result: await assignRole(await actorFromAuth(auth), params.id, b.role as (typeof ROLES)[number], b.reason) });
});
