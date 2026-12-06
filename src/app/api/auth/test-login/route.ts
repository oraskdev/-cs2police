import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { env } from "@/lib/env";
import { createSession } from "@/lib/session";
import { upsertUserFromSteam } from "@/lib/users";
import { isSteamId64 } from "@/lib/steam/ids";

/**
 * Synthetic sign-in for automated tests ONLY. Returns 404 unless ALLOW_TEST_LOGIN=1 AND the
 * configured origin is http://localhost — so it cannot be enabled on a deployed HTTPS origin.
 */
export const POST = route(async (req) => {
  if (!env.allowTestLogin) return fail(404, "Not found");
  const b = await body(req, z.object({ steamId: z.string() }));
  if (!isSteamId64(b.steamId)) return fail(400, "bad steamId");
  const user = await upsertUserFromSteam(b.steamId);
  await createSession(user);
  return json({ ok: true, id: user.id, role: user.role });
}, { csrf: false });
