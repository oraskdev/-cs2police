import { env } from "../env";
import { providerFetch } from "../usage";
import { UPSTREAM_LIMIT, applyQuery, buildFilter, cacheKey, parseServerList, type Server, type ServerQuery } from "@/tools/research/servers.logic";

const API = "https://api.steampowered.com/IGameServersService/GetServerList/v1/";
const TTL_MS = 60_000;
const MAX_ENTRIES = 200;

export type ServerListResult =
  | { available: true; servers: Server[]; fetchedAt: string; cached: boolean }
  | { available: false; reason: "no_api_key" | "provider_error" };

const cache = new Map<string, { at: number; servers: Server[]; fetchedAt: string }>();

/** Official Steam Web API server list for CS2 dedicated servers. Cached 60 s in memory per distinct query. */
export async function listServers(q: ServerQuery, fetcher: typeof providerFetch = providerFetch): Promise<ServerListResult> {
  const key = env.steamApiKey;
  if (!key) return { available: false, reason: "no_api_key" };
  const ck = cacheKey(q);
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return { available: true, servers: hit.servers, fetchedAt: hit.fetchedAt, cached: true };
  try {
    const qs = new URLSearchParams({ key, filter: buildFilter(q), limit: String(UPSTREAM_LIMIT) });
    const res = await fetcher("steam", `${API}?${qs}`, {}, { timeoutMs: 10_000, retries: 1 });
    if (!res.ok) return { available: false, reason: "provider_error" };
    const servers = applyQuery(parseServerList(await res.json()), q);
    const fetchedAt = new Date().toISOString();
    if (cache.size >= MAX_ENTRIES) { for (const [k, v] of cache) if (Date.now() - v.at >= TTL_MS) cache.delete(k); if (cache.size >= MAX_ENTRIES) cache.clear(); }
    cache.set(ck, { at: Date.now(), servers, fetchedAt });
    return { available: true, servers, fetchedAt, cached: false };
  } catch {
    return { available: false, reason: "provider_error" };
  }
}

/** Test hook. */
export function clearServerCache() { cache.clear(); }
