import { db } from "../db";
import { env } from "../env";
import { getSetting } from "../settings";
import { providerFetch } from "../usage";
import { isSteamId64 } from "./ids";

const API = "https://api.steampowered.com";

export type SteamSummary = {
  steamId: string;
  personaName: string;
  profileUrl: string;
  avatar: string | null;
  /** 1 = private/friends-only, 3 = public (Steam "communityvisibilitystate") */
  visibility: number;
  /** Unix seconds; only present when the profile is public */
  timeCreated: number | null;
  countryCode: string | null;
  /** Steam "profilestate" === 1: the owner has set up a community profile. Absent on results cached before this field existed. */
  profileConfigured?: boolean;
};

export type SteamBans = {
  steamId: string;
  communityBanned: boolean;
  vacBanned: boolean;
  numberOfVacBans: number;
  daysSinceLastBan: number;
  numberOfGameBans: number;
  economyBan: string;
};

export type ProfileResult = {
  steamId: string;
  summary: SteamSummary | null;
  bans: SteamBans | null;
  fetchedAt: string;
  fromCache: boolean;
  /** Reason data could not be loaded, if any. Unavailable is never treated as "clean". */
  unavailable: null | "no_api_key" | "provider_error" | "not_found";
  /** Extra public account data and the CS2Police Trust Score. Only attached by player lookups (see steam/insights.ts). */
  insights?: import("./insights").PlayerInsights | null;
  /** Community-reported account note; not a Steam or esports verification. */
  featuredProfile?: boolean;
};

export class SteamUnavailable extends Error {}

function key(): string {
  const k = env.steamApiKey;
  if (!k) throw new SteamUnavailable("STEAM_API_KEY is not configured");
  return k;
}

async function steamJson<T>(path: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ key: key(), ...params });
  const res = await providerFetch("steam", `${API}${path}?${qs}`);
  if (!res.ok) throw new Error(`steam HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function resolveVanity(vanity: string): Promise<string | null> {
  const v = vanity.toLowerCase();
  const cached = await db.vanityCache.findUnique({ where: { vanity: v } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < 60 * 60_000) return cached.steamId;
  const data = await steamJson<{ response: { success: number; steamid?: string } }>("/ISteamUser/ResolveVanityURL/v1/", { vanityurl: vanity });
  const id = data.response.success === 1 && data.response.steamid && isSteamId64(data.response.steamid) ? data.response.steamid : null;
  await db.vanityCache.upsert({ where: { vanity: v }, create: { vanity: v, steamId: id }, update: { steamId: id, fetchedAt: new Date() } });
  return id;
}

type RawSummary = { steamid: string; personaname: string; profileurl: string; avatarfull?: string; communityvisibilitystate: number; timecreated?: number; loccountrycode?: string; profilestate?: number };
type RawBans = { SteamId: string; CommunityBanned: boolean; VACBanned: boolean; NumberOfVACBans: number; DaysSinceLastBan: number; NumberOfGameBans: number; EconomyBan: string };

function mapSummary(p: RawSummary): SteamSummary {
  return {
    steamId: p.steamid,
    personaName: p.personaname,
    profileUrl: `https://steamcommunity.com/profiles/${p.steamid}`,
    avatar: p.avatarfull && /^https:\/\/avatars\.[a-z0-9.-]*steamstatic\.com\//.test(p.avatarfull) ? p.avatarfull : null,
    visibility: p.communityvisibilitystate,
    timeCreated: p.timecreated ?? null,
    countryCode: typeof p.loccountrycode === "string" && /^[A-Za-z]{2}$/.test(p.loccountrycode) ? p.loccountrycode.toUpperCase() : null,
    profileConfigured: p.profilestate === 1,
  };
}

function mapBans(b: RawBans): SteamBans {
  return {
    steamId: b.SteamId,
    communityBanned: b.CommunityBanned,
    vacBanned: b.VACBanned,
    numberOfVacBans: b.NumberOfVACBans,
    daysSinceLastBan: b.DaysSinceLastBan,
    numberOfGameBans: b.NumberOfGameBans,
    economyBan: b.EconomyBan,
  };
}

/** Live fetch of bans for up to 100 ids (used by the monitoring worker). */
export async function fetchBans(ids: string[]): Promise<SteamBans[]> {
  const clean = ids.filter(isSteamId64).slice(0, 100);
  if (!clean.length) return [];
  const data = await steamJson<{ players: RawBans[] }>("/ISteamUser/GetPlayerBans/v1/", { steamids: clean.join(",") });
  return data.players.map(mapBans);
}

export async function fetchSummaries(ids: string[]): Promise<SteamSummary[]> {
  const clean = ids.filter(isSteamId64).slice(0, 100);
  if (!clean.length) return [];
  const data = await steamJson<{ response: { players: RawSummary[] } }>("/ISteamUser/GetPlayerSummaries/v2/", { steamids: clean.join(",") });
  return data.response.players.map(mapSummary);
}

/** Cached public profile + bans lookup with honest "unavailable" states. */
export async function getProfile(steamId: string, opts: { fresh?: boolean } = {}): Promise<ProfileResult> {
  if (!isSteamId64(steamId)) throw new Error("invalid SteamID64");
  const ttlMin = await getSetting("retention.cache_minutes");
  const cached = await db.steamProfileCache.findUnique({ where: { steamId } });
  if (cached && !opts.fresh && Date.now() - cached.fetchedAt.getTime() < ttlMin * 60_000) {
    return { steamId, summary: cached.summary as SteamSummary | null, bans: cached.bans as SteamBans | null, fetchedAt: cached.fetchedAt.toISOString(), fromCache: true, unavailable: cached.summary ? null : "not_found" };
  }
  if (!env.steamApiKey) {
    return { steamId, summary: null, bans: null, fetchedAt: new Date().toISOString(), fromCache: false, unavailable: "no_api_key" };
  }
  try {
    const [summaries, bans] = await Promise.all([fetchSummaries([steamId]), fetchBans([steamId])]);
    const summary = summaries[0] ?? null;
    const ban = bans[0] ?? null;
    const now = new Date();
    await db.steamProfileCache.upsert({
      where: { steamId },
      create: { steamId, summary: summary as never, bans: ban as never, fetchedAt: now },
      update: { summary: summary as never, bans: ban as never, fetchedAt: now },
    });
    return { steamId, summary, bans: ban, fetchedAt: now.toISOString(), fromCache: false, unavailable: summary ? null : "not_found" };
  } catch {
    if (cached) {
      // Serve stale data, clearly timestamped, rather than nothing.
      return { steamId, summary: cached.summary as SteamSummary | null, bans: cached.bans as SteamBans | null, fetchedAt: cached.fetchedAt.toISOString(), fromCache: true, unavailable: null };
    }
    return { steamId, summary: null, bans: null, fetchedAt: new Date().toISOString(), fromCache: false, unavailable: "provider_error" };
  }
}

/** Current CS2 concurrent players (Steam appid 730). Official ISteamUserStats endpoint; no key required. */
export async function fetchCs2PlayerCount(): Promise<number | null> {
  try {
    const res = await providerFetch("steam", `${API}/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=730`);
    const j = (await res.json()) as { response?: { player_count?: number; result?: number } };
    return j.response?.result === 1 && typeof j.response.player_count === "number" ? j.response.player_count : null;
  } catch {
    return null;
  }
}

export type Cs2ServerStatus = {
  fetchedAt: string;
  services: Record<string, string>;
  matchmaking: { scheduler?: string; onlineServers?: number; onlinePlayers?: number; searchingPlayers?: number; searchSecondsAvg?: number } | null;
  datacenters: { name: string; capacity: string; load: string }[];
};

/** Official Valve game-coordinator status for CS2 (ICSGOServers_730). Requires the Web API key. */
export async function fetchCs2ServerStatus(): Promise<Cs2ServerStatus | null> {
  if (!env.steamApiKey) return null;
  try {
    const j = await steamJson<{ result?: { services?: Record<string, string>; matchmaking?: Record<string, number | string>; datacenters?: Record<string, { capacity: string; load: string }> } }>("/ICSGOServers_730/GetGameServersStatus/v1/", {});
    const r = j.result;
    if (!r) return null;
    const mm = r.matchmaking;
    return {
      fetchedAt: new Date().toISOString(),
      services: r.services ?? {},
      matchmaking: mm ? { scheduler: String(mm.scheduler ?? ""), onlineServers: Number(mm.online_servers) || undefined, onlinePlayers: Number(mm.online_players) || undefined, searchingPlayers: Number(mm.searching_players) || undefined, searchSecondsAvg: Number(mm.search_seconds_avg) || undefined } : null,
      datacenters: Object.entries(r.datacenters ?? {}).map(([name, d]) => ({ name, capacity: d.capacity, load: d.load })),
    };
  } catch {
    return null;
  }
}

export type SteamNewsItem = { gid: string; title: string; url: string; author: string; contents: string; date: number; feedlabel: string; feedname: string };

/** Official news feed for CS2 (appid 730). Used for the patch tracker; no key required. */
export async function fetchCs2News(count = 20): Promise<SteamNewsItem[]> {
  const res = await providerFetch("steam", `${API}/ISteamNews/GetNewsForApp/v2/?appid=730&count=${count}&maxlength=0&feeds=steam_community_announcements`);
  const j = (await res.json()) as { appnews?: { newsitems?: SteamNewsItem[] } };
  return j.appnews?.newsitems ?? [];
}
