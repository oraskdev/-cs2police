import { db } from "../db";
import { env } from "../env";
import { getLeetify, type LeetifyResult } from "../leetify";
import { computeTrustScore, type TrustInput, type TrustResult } from "../trust-score";
import { providerFetch } from "../usage";
import type { ProfileResult } from "./api";
import { isSteamId64 } from "./ids";

/**
 * Extra public account data for the player check, on top of the profile summary and ban record.
 * Every value is either real data from Steam, explicitly "not shared" (privacy settings), or "unavailable"
 * (missing key / Steam error). Nothing is guessed and unknown is never shown as zero.
 */

/** Fixed provider host. Never built from user input. */
const API = "https://api.steampowered.com";
const CS2_APPID = 730;
const TTL_MS = 15 * 60_000;
/** A result with a failed call is retried sooner. */
const TTL_PARTIAL_MS = 2 * 60_000;
/** Extras live in SteamProfileCache under this key prefix (no schema change; cleaned up by the same jobs). */
const cacheKey = (steamId: string) => `insights:${steamId}`;

export type Datum<T> = { state: "ok"; value: T } | { state: "not_shared" } | { state: "unavailable" };

export type Cs2LifetimeStats = {
  kills: number | null; deaths: number | null; headshotKills: number | null;
  roundsWon: number | null; roundsPlayed: number | null; matchesWon: number | null; matchesPlayed: number | null;
  mvps: number | null; shotsHit: number | null; shotsFired: number | null;
};

export type SteamExtras = {
  fetchedAt: string;
  steamLevel: Datum<number>;
  /** `cs2: null` = game details are public but CS2 is not among the visible games. Minutes as Steam reports them. */
  games: Datum<{ count: number; cs2: { totalMinutes: number; twoWeeksMinutes: number } | null }>;
  /** Count only. The list itself is discarded immediately and never stored or returned. */
  friends: Datum<number>;
  badges: Datum<{ count: number; xp: number | null }>;
  cs2Stats: Datum<Cs2LifetimeStats>;
};

export type PlayerInsights = SteamExtras & { fromCache: boolean; leetify: LeetifyResult; trust: TrustResult };

type Raw = { status: number; body: unknown };
export type ExtrasFetcher = (path: string, params: Record<string, string>, provider?: string) => Promise<Raw>;

const liveFetcher: ExtrasFetcher = async (path, params, provider = "steam") => {
  const key = env.steamApiKey;
  if (!key) throw new Error("STEAM_API_KEY is not configured");
  const res = await providerFetch(provider, `${API}${path}?${new URLSearchParams({ key, ...params })}`, {}, { timeoutMs: 5000, retries: 0 });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
/** Steam answers 401/403 (and 400 for game stats) when privacy settings hide the data. */
const hidden = (status: number) => status === 400 || status === 401 || status === 403;

export function parseLevel(r: Raw): Datum<number> {
  if (hidden(r.status)) return { state: "not_shared" };
  const resp = obj(obj(r.body)?.response);
  if (r.status !== 200 || !resp) return { state: "unavailable" };
  const lvl = count(resp.player_level);
  return lvl === null ? { state: "not_shared" } : { state: "ok", value: lvl };
}

export function parseGames(r: Raw): SteamExtras["games"] {
  if (hidden(r.status)) return { state: "not_shared" };
  const resp = obj(obj(r.body)?.response);
  if (r.status !== 200 || !resp) return { state: "unavailable" };
  const n = count(resp.game_count);
  if (n === null) return { state: "not_shared" }; // empty response = game details are private
  const g = (Array.isArray(resp.games) ? resp.games : []).map(obj).find((x) => x?.appid === CS2_APPID);
  return { state: "ok", value: { count: n, cs2: g ? { totalMinutes: count(g.playtime_forever) ?? 0, twoWeeksMinutes: count(g.playtime_2weeks) ?? 0 } : null } };
}

export function parseFriends(r: Raw): Datum<number> {
  if (hidden(r.status)) return { state: "not_shared" };
  const list = obj(obj(r.body)?.friendslist)?.friends;
  if (r.status !== 200 || !Array.isArray(list)) return { state: "unavailable" };
  return { state: "ok", value: list.length };
}

export function parseBadges(r: Raw): SteamExtras["badges"] {
  if (hidden(r.status)) return { state: "not_shared" };
  const resp = obj(obj(r.body)?.response);
  if (r.status !== 200 || !resp) return { state: "unavailable" };
  if (!Array.isArray(resp.badges)) return { state: "not_shared" };
  return { state: "ok", value: { count: resp.badges.length, xp: count(resp.player_xp) } };
}

export function parseCs2Stats(r: Raw): Datum<Cs2LifetimeStats> {
  if (hidden(r.status)) return { state: "not_shared" };
  const list = obj(obj(r.body)?.playerstats)?.stats;
  if (r.status !== 200) return { state: "unavailable" };
  if (!Array.isArray(list)) return { state: "not_shared" };
  const m = new Map<string, number>();
  for (const s of list) { const o = obj(s); const v = count(o?.value); if (o && typeof o.name === "string" && v !== null) m.set(o.name, v); }
  const g = (k: string) => m.get(k) ?? null;
  return { state: "ok", value: {
    kills: g("total_kills"), deaths: g("total_deaths"), headshotKills: g("total_kills_headshot"),
    roundsWon: g("total_wins"), roundsPlayed: g("total_rounds_played"), matchesWon: g("total_matches_won"), matchesPlayed: g("total_matches_played"),
    mvps: g("total_mvps"), shotsHit: g("total_shots_hit"), shotsFired: g("total_shots_fired"),
  } };
}

const UNAVAILABLE = { state: "unavailable" } as const;

/** Five independent calls in parallel; one failing never affects the others. */
export async function fetchSteamExtras(steamId: string, fetcher: ExtrasFetcher = liveFetcher, now = new Date()): Promise<SteamExtras> {
  const call = <T>(p: Promise<Raw>, parse: (r: Raw) => T): Promise<T | typeof UNAVAILABLE> => p.then(parse).catch(() => UNAVAILABLE);
  const run = (path: string, params: Record<string, string>, provider?: string) => { try { return fetcher(path, { steamid: steamId, ...params }, provider); } catch (e) { return Promise.reject(e); } };
  const [steamLevel, games, friends, badges, cs2Stats] = await Promise.all([
    call(run("/IPlayerService/GetSteamLevel/v1/", {}), parseLevel),
    call(run("/IPlayerService/GetOwnedGames/v1/", { include_played_free_games: "1", include_appinfo: "0" }), parseGames),
    call(run("/ISteamUser/GetFriendList/v1/", { relationship: "friend" }), parseFriends),
    call(run("/IPlayerService/GetBadges/v1/", {}), parseBadges),
    // Own breaker name: Steam answers this one with errors for many private profiles, which must not trip the main Steam breaker.
    call(run("/ISteamUserStats/GetUserStatsForGame/v2/", { appid: String(CS2_APPID) }, "steam_stats"), parseCs2Stats),
  ]);
  return { fetchedAt: now.toISOString(), steamLevel, games, friends, badges, cs2Stats };
}

const allUnavailable = (now: Date): SteamExtras => ({ fetchedAt: now.toISOString(), steamLevel: UNAVAILABLE, games: UNAVAILABLE, friends: UNAVAILABLE, badges: UNAVAILABLE, cs2Stats: UNAVAILABLE });
const hasFailure = (e: SteamExtras) => [e.steamLevel, e.games, e.friends, e.badges, e.cs2Stats].some((d) => d.state === "unavailable");
const isExtras = (v: unknown): v is SteamExtras => { const o = obj(v); return !!o && typeof o.fetchedAt === "string" && ["steamLevel", "games", "friends", "badges", "cs2Stats"].every((k) => typeof obj(o[k])?.state === "string"); };

/** Cached (15 minutes) extras for one account. */
export async function getSteamExtras(steamId: string, opts: { fetcher?: ExtrasFetcher; now?: Date } = {}): Promise<SteamExtras & { fromCache: boolean }> {
  if (!isSteamId64(steamId)) throw new Error("invalid SteamID64");
  const now = opts.now ?? new Date();
  const cached = await db.steamProfileCache.findUnique({ where: { steamId: cacheKey(steamId) } }).catch(() => null);
  const old = cached && isExtras(cached.summary) ? cached.summary : null;
  if (old && now.getTime() - cached!.fetchedAt.getTime() < (hasFailure(old) ? TTL_PARTIAL_MS : TTL_MS)) return { ...old, fromCache: true };
  if (!opts.fetcher && !env.steamApiKey) return { ...allUnavailable(now), fromCache: false };
  const fresh = await fetchSteamExtras(steamId, opts.fetcher, now);
  await db.steamProfileCache.upsert({ where: { steamId: cacheKey(steamId) }, create: { steamId: cacheKey(steamId), summary: fresh as never, fetchedAt: now }, update: { summary: fresh as never, fetchedAt: now } }).catch(() => null);
  return { ...fresh, fromCache: false };
}

/** CS2 minutes usable as a signal. A listed game with 0 minutes may just be hidden playtime, so it counts as unknown. */
export function knownCs2Minutes(games: SteamExtras["games"]): number | null {
  if (games.state !== "ok") return null;
  if (!games.value.cs2) return 0; // game details are public and CS2 is not on the account's visible list
  return games.value.cs2.totalMinutes > 0 ? games.value.cs2.totalMinutes : null;
}

/** Maps what we fetched to the scoring inputs. Performance numbers are deliberately not passed on. */
export function trustInput(profile: ProfileResult, extras: SteamExtras, leetify: LeetifyResult): TrustInput {
  const s = profile.summary;
  const val = <T>(d: Datum<T>): T | null => (d.state === "ok" ? d.value : null);
  return {
    bans: profile.bans,
    visibility: s ? s.visibility : null,
    profileConfigured: s && typeof s.profileConfigured === "boolean" ? s.profileConfigured : null,
    accountCreated: s?.timeCreated ?? null,
    steamLevel: val(extras.steamLevel),
    cs2Minutes: knownCs2Minutes(extras.games),
    gamesOwned: extras.games.state === "ok" ? extras.games.value.count : null,
    friendCount: val(extras.friends),
    matchHistory: leetify.state === "ok" ? { totalMatches: leetify.profile.totalMatches, firstMatchDate: leetify.profile.firstMatchDate, bans: leetify.profile.bans } : null,
  };
}

/** Builds the full insights block for a loaded profile. Returns null when there is no profile to describe. */
export async function getPlayerInsights(profile: ProfileResult, opts: { fetcher?: ExtrasFetcher; leetify?: LeetifyResult; now?: Date } = {}): Promise<PlayerInsights | null> {
  if (!profile.summary) return null;
  const now = opts.now ?? new Date();
  const [extras, leetify] = await Promise.all([
    getSteamExtras(profile.steamId, { fetcher: opts.fetcher, now }),
    opts.leetify ? Promise.resolve(opts.leetify) : getLeetify(profile.steamId).catch((): LeetifyResult => ({ state: "unavailable", fetchedAt: now.toISOString() })),
  ]);
  return { ...extras, leetify, trust: computeTrustScore(trustInput(profile, extras, leetify), now) };
}

/** Convenience: attaches insights to a profile result. Failures leave the profile untouched. */
export async function withInsights(profile: ProfileResult): Promise<ProfileResult> {
  try { return { ...profile, insights: await getPlayerInsights(profile) }; } catch { return { ...profile, insights: null }; }
}
