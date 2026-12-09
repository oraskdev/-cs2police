import { fail, json, route } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { clientIp } from "@/lib/session";
import { listServers } from "@/lib/steam/servers";
import { MAX_RESULTS, normaliseQuery } from "@/tools/research/servers.logic";

const PER_MINUTE = 20;

/** CS2 community server list from the official Steam Web API (IGameServersService/GetServerList). No scraping. */
export const GET = route(async (req) => {
  const rl = await rateLimit(`servers:${ipHash(await clientIp())}`, PER_MINUTE, 60);
  if (!rl.ok) return fail(429, "Too many server list requests. Please wait a minute and try again.", "rate_limited");
  const p = new URL(req.url).searchParams;
  const q = normaliseQuery({ map: p.get("map"), name: p.get("name"), region: p.get("region"), notFull: p.get("notFull"), notEmpty: p.get("notEmpty"), secure: p.get("secure") });
  const r = await listServers(q);
  if (!r.available) {
    const msg = r.reason === "no_api_key" ? "The server browser is not configured on this deployment (no Steam Web API key)." : "Steam's server list did not answer. Please try again shortly.";
    return json({ available: false, reason: r.reason, message: msg, servers: [] });
  }
  return json({ available: true, servers: r.servers, max: MAX_RESULTS, fetchedAt: r.fetchedAt, cached: r.cached, query: q, source: "Steam Web API IGameServersService/GetServerList (appid 730, dedicated)" });
});
