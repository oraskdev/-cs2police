/**
 * Pure helpers for the community server browser: builds Valve's master-server filter string for
 * IGameServersService/GetServerList and parses its response. Shared by the API route (server) and the table (client).
 */

export const MAX_RESULTS = 100;
/** How many servers we ask Steam for before applying our own region filter and cap. */
export const UPSTREAM_LIMIT = 500;

/** Region codes from Valve's Master Server Query Protocol. Servers self-report this value. */
export const REGIONS: Record<number, string> = { 0: "US East", 1: "US West", 2: "South America", 3: "Europe", 4: "Asia", 5: "Australia", 6: "Middle East", 7: "Africa", 255: "Rest of world / unset" };

export type ServerQuery = { map?: string; name?: string; region?: number; notFull?: boolean; notEmpty?: boolean; secure?: boolean };

export type Server = { name: string; addr: string; ip: string; port: number; map: string; players: number; maxPlayers: number; bots: number; region: number; secure: boolean; os: string; version: string; tags: string[] };

const clean = (s: string, max: number) => s.replace(/[\\*\u0000-\u001f]/g, "").trim().slice(0, max);

/** Normalises user input; anything that could inject extra filter clauses (backslashes, control characters) is removed. */
export function normaliseQuery(q: Record<string, string | null | undefined>): ServerQuery {
  const out: ServerQuery = {};
  const map = (q.map ?? "").trim().toLowerCase();
  if (/^[a-z0-9_]{1,48}$/.test(map)) out.map = map; // map names are plain identifiers; anything else is ignored
  const name = clean(q.name ?? "", 48);
  if (name) out.name = name;
  const region = Number(q.region);
  if (q.region !== undefined && q.region !== null && q.region !== "" && Number.isInteger(region) && region in REGIONS) out.region = region;
  if (q.notFull === "1") out.notFull = true;
  if (q.notEmpty === "1") out.notEmpty = true;
  if (q.secure === "1") out.secure = true;
  return out;
}

/** Valve filter string. Always restricted to CS2 (\appid\730) dedicated servers. Region is applied after the call. */
export function buildFilter(q: ServerQuery): string {
  let f = "\\appid\\730\\dedicated\\1";
  if (q.secure) f += "\\secure\\1";
  if (q.notFull) f += "\\full\\1"; // Valve: \full\1 = servers that are not full
  if (q.notEmpty) f += "\\empty\\1"; // Valve: \empty\1 = servers that are not empty
  if (q.map) f += `\\map\\${q.map}`;
  if (q.name) f += `\\name_match\\*${q.name}*`;
  return f;
}

export const cacheKey = (q: ServerQuery) => `${buildFilter(q)}|${q.region ?? ""}`;

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const str = (v: unknown, max = 128) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").slice(0, max) : "");
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

/** Parses the GetServerList JSON. Entries without a usable IPv4 address and game port are dropped. */
export function parseServerList(json: unknown): Server[] {
  const list = (json as { response?: { servers?: unknown } })?.response?.servers;
  if (!Array.isArray(list)) return [];
  const out: Server[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as Record<string, unknown>;
    if (s.appid !== undefined && s.appid !== 730) continue;
    const addr = str(s.addr, 64);
    const ip = addr.split(":")[0];
    const port = int(s.gameport) || Number(addr.split(":")[1]) || 0;
    if (!IPV4.test(ip) || port < 1 || port > 65535) continue;
    out.push({
      name: str(s.name) || "(unnamed server)", addr: `${ip}:${port}`, ip, port, map: str(s.map, 64), players: int(s.players), maxPlayers: int(s.max_players), bots: int(s.bots),
      region: typeof s.region === "number" ? s.region : 255, secure: s.secure === true, os: str(s.os, 4), version: str(s.version, 32),
      tags: str(s.gametype, 256).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12),
    });
  }
  return out;
}

export function applyQuery(servers: Server[], q: ServerQuery): Server[] {
  const r = q.region === undefined ? servers : servers.filter((s) => s.region === q.region);
  return r.slice(0, MAX_RESULTS);
}

export type SortKey = "players" | "map" | "name";
export function sortServers(list: Server[], key: SortKey, dir: "asc" | "desc"): Server[] {
  const m = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const c = key === "players" ? a.players - b.players || a.maxPlayers - b.maxPlayers : key === "map" ? a.map.localeCompare(b.map) : a.name.localeCompare(b.name);
    return c * m || a.addr.localeCompare(b.addr);
  });
}

/** Valve's official connect URL scheme. Only ever built from a validated IPv4 address and port. */
export function connectUrl(s: Pick<Server, "ip" | "port">): string | null {
  return IPV4.test(s.ip) && s.port > 0 && s.port <= 65535 ? `steam://connect/${s.ip}:${s.port}` : null;
}
