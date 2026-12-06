import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { STAFF_ROLES } from "@/lib/rbac";
import { actorFromAuth, promoteBySteamId } from "@/lib/admin/users";

const S = z.object({ steamId: z.string().regex(/^\d{17}$/, "Enter a 17-digit SteamID64."), role: z.enum(STAFF_ROLES as [string, ...string[]]), reason: z.string().max(500) });

/** Promote an existing account to a staff role by SteamID64 (OWNER only, re-auth). */
export const POST = adminRoute("staff.manage", async ({ auth, req }) => {
  const b = await body(req, S);
  return json({ ok: true, result: await promoteBySteamId(await actorFromAuth(auth), b.steamId, b.role as (typeof STAFF_ROLES)[number], b.reason) });
});
