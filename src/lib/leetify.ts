import { env } from "./env";
import { flag } from "./settings";
import { isSteamId64 } from "./steam/ids";
import { providerFetch } from "./usage";

/**
 * Optional match-performance data from Leetify's public API (https://api-public-docs.cs-prod.leetify.com/).
 *
 * Leetify's developer guidelines apply to everything here:
 *  - attribution ("Data Provided by Leetify", a "View on Leetify" link) is rendered wherever this data is shown;
 *  - metrics are passed through with Leetify's own names, scales and values — nothing is recalculated;
 *  - responses may only be cached temporarily (max 8 hours) and never archived. This module therefore keeps
 *    them in process memory only, for 15 minutes, and never writes them to the database.
 * Other players (recent_teammates) are dropped and never leave this module.
 */

/** Fixed provider host. Never built from user input. */
const API = "https://api-public.cs-prod.leetify.com";
const TTL_MS = 15 * 60_000;
const MAX_ENTRIES = 2000;
export const LEETIFY_RECENT_MATCHES = 8;

export type LeetifyMatch = { finishedAt: string; source: string | null; outcome: "win" | "loss" | "tie" | null; map: string | null; score: [number, number] | null };
export type LeetifyProfile = {
  name: string | null;
  profileUrl: string;
  /** Fraction 0–1 exactly as Leetify returns it. */
  winrate: number | null;
  totalMatches: number | null;
  firstMatchDate: string | null;
  bans: { platform: string; since: string | null }[];
  ranks: { leetify: number | null; premier: number | null; faceit: number | null; faceitElo: number | null; wingman: number | null; renown: number | null; competitive: { map: string; rank: number }[] };
  rating: { aim: number | null; positioning: number | null; utility: number | null };
  stats: { reactionTimeMs: number | null; preaim: number | null; accuracyHead: number | null; accuracyEnemySpotted: number | null; sprayAccuracy: number | null; counterStrafing: number | null };
  recentMatches: LeetifyMatch[];
};

export type LeetifyResult =
  | { state: "ok"; fetchedAt: string; profile: LeetifyProfile }
  /** Leetify has no profile for this SteamID (HTTP 404). */
  | { state: "none"; fetchedAt: string }
  /** A profile exists but its owner has not made it public. Nothing else is kept. */
  | { state: "private"; fetchedAt: string }
  /** Timeout, error or a response we could not read. */
  | { state: "unavailable"; fetchedAt: string }
  /** Kill switch is off: Leetify was not contacted. */
  | { state: "disabled" };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown, max = 80): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const isoDate = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const mapName = (v: unknown): string | null => { const s = str(v, 40); return s && /^[a-z0-9_]+$/i.test(s) ? s : null; };

export function leetifyProfileUrl(steamId: string): string {
  return `https://leetify.com/app/profile/${steamId}`;
}

/** Pure interpretation of GET /v3/profile. Returns null when the body is not a profile for this SteamID. */
export function parseLeetifyProfile(j: unknown, steamId: string): { privacy: "public" | "other"; profile: LeetifyProfile } | null {
  const r = obj(j);
  if (typeof r.privacy_mode !== "string") return null;
  if (r.steam64_id !== undefined && r.steam64_id !== steamId) return null;
  const ranks = obj(r.ranks), rating = obj(r.rating), stats = obj(r.stats);
  const profile: LeetifyProfile = {
    name: str(r.name),
    profileUrl: leetifyProfileUrl(steamId),
    winrate: num(r.winrate),
    totalMatches: num(r.total_matches),
    firstMatchDate: isoDate(r.first_match_date),
    bans: (Array.isArray(r.bans) ? r.bans : []).slice(0, 10).flatMap((b) => { const platform = str(obj(b).platform, 30); return platform ? [{ platform, since: isoDate(obj(b).banned_since) }] : []; }),
    ranks: {
      leetify: num(ranks.leetify), premier: num(ranks.premier), faceit: num(ranks.faceit), faceitElo: num(ranks.faceit_elo), wingman: num(ranks.wingman), renown: num(ranks.renown),
      competitive: (Array.isArray(ranks.competitive) ? ranks.competitive : []).slice(0, 30).flatMap((c) => { const map = mapName(obj(c).map_name), rank = num(obj(c).rank); return map && rank !== null && rank > 0 ? [{ map, rank }] : []; }),
    },
    rating: { aim: num(rating.aim), positioning: num(rating.positioning), utility: num(rating.utility) },
    stats: {
      reactionTimeMs: num(stats.reaction_time_ms), preaim: num(stats.preaim), accuracyHead: num(stats.accuracy_head),
      accuracyEnemySpotted: num(stats.accuracy_enemy_spotted), sprayAccuracy: num(stats.spray_accuracy), counterStrafing: num(stats.counter_strafing_good_shots_ratio),
    },
    recentMatches: (Array.isArray(r.recent_matches) ? r.recent_matches : []).slice(0, LEETIFY_RECENT_MATCHES).flatMap((m): LeetifyMatch[] => {
      const o = obj(m), finishedAt = isoDate(o.finished_at);
      if (!finishedAt) return [];
      const sc = Array.isArray(o.score) && o.score.length === 2 && o.score.every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 1000) ? ([o.score[0], o.score[1]] as [number, number]) : null;
      return [{ finishedAt, source: str(o.data_source, 30), outcome: o.outcome === "win" || o.outcome === "loss" || o.outcome === "tie" ? o.outcome : null, map: mapName(o.map_name), score: sc }];
    }),
  };
  return { privacy: r.privacy_mode === "public" ? "public" : "other", profile };
}

const cache = new Map<string, { at: number; value: LeetifyResult }>();
/** Test hook / admin cache clear. */
export function clearLeetifyCache() { cache.clear(); }

/** One uncached request. Never throws. */
export async function fetchLeetifyProfile(steamId: string): Promise<LeetifyResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const key = env.leetifyApiKey;
    const res = await providerFetch("leetify", `${API}/v3/profile?steam64_id=${steamId}`, { headers: { Accept: "application/json", ...(key ? { _leetify_key: key } : {}) } }, { timeoutMs: 7000, retries: 0 });
    if (res.status === 404) return { state: "none", fetchedAt };
    if (!res.ok) return { state: "unavailable", fetchedAt };
    const parsed = parseLeetifyProfile(await res.json(), steamId);
    if (!parsed) return { state: "unavailable", fetchedAt };
    return parsed.privacy === "public" ? { state: "ok", fetchedAt, profile: parsed.profile } : { state: "private", fetchedAt };
  } catch {
    return { state: "unavailable", fetchedAt };
  }
}

/** Cached (memory only, 15 minutes; failures 2 minutes) Leetify profile, honouring the `flag.leetify` kill switch. */
export async function getLeetify(steamId: string): Promise<LeetifyResult> {
  if (!isSteamId64(steamId)) throw new Error("invalid SteamID64");
  if (!(await flag("flag.leetify").catch(() => false))) return { state: "disabled" };
  const hit = cache.get(steamId);
  if (hit && Date.now() - hit.at < (hit.value.state === "unavailable" ? 2 * 60_000 : TTL_MS)) return hit.value;
  const value = await fetchLeetifyProfile(steamId);
  if (cache.size >= MAX_ENTRIES) { // drop expired entries first, then the oldest
    for (const [k, v] of cache) if (Date.now() - v.at >= TTL_MS) cache.delete(k);
    while (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  }
  cache.delete(steamId);
  cache.set(steamId, { at: Date.now(), value });
  return value;
}
