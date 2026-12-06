import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { clientIp } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { getSetting } from "@/lib/settings";
import { lookup } from "@/lib/lookup";
import { faceitEnabled, faceitLookup } from "@/lib/faceit";

/** Public FACEIT lookup. Answers 404 while the optional module is off, exactly like a route that does not exist. */
export const POST = route(async (req) => {
  if (!(await faceitEnabled())) return fail(404, "Not found");
  const b = await body(req, z.object({ input: z.string().min(1).max(200), stats: z.boolean().optional() }));
  const perMin = await getSetting("limit.lookups_per_minute");
  if (!(await rateLimit(`faceit:${ipHash(await clientIp())}`, perMin, 60)).ok) return fail(429, "Too many lookups. Please wait a minute and try again.", "rate_limited");
  const who = await lookup(b.input);
  if (!who.ok) return fail(who.status, who.error);
  const r = await faceitLookup(who.steamId, !!b.stats);
  if (!r.ok) return fail(r.status, r.error);
  return json({ steamId: who.steamId, player: r.player, stats: r.stats, fetchedAt: r.fetchedAt });
});
