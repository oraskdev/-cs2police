import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { lookup } from "@/lib/lookup";
import { clearLeetifyCache, type LeetifyResult } from "@/lib/leetify";
import { invalidateSettings } from "@/lib/settings";
import type { ProfileResult } from "@/lib/steam/api";
import { fetchSteamExtras, getPlayerInsights, getSteamExtras, knownCs2Minutes, parseBadges, parseCs2Stats, parseFriends, parseGames, parseLevel, trustInput, type ExtrasFetcher } from "@/lib/steam/insights";

// Synthetic SteamID64s in a range no real account uses in these tests.
const PUB = "76561199990000101", PRIV = "76561199990000102", LOOK = "76561199990000103";
const NOW = new Date("2026-12-06T12:00:00Z");
const cleanup = async () => { await db.steamProfileCache.deleteMany({ where: { OR: [{ steamId: { in: [PUB, PRIV, LOOK] } }, { steamId: { startsWith: "insights:7656119999" } }] } }); };

const profile = (steamId: string, over: Partial<NonNullable<ProfileResult["summary"]>> = {}): ProfileResult => ({
  steamId, fetchedAt: NOW.toISOString(), fromCache: false, unavailable: null,
  summary: { steamId, personaName: "insights-test", profileUrl: `https://steamcommunity.com/profiles/${steamId}`, avatar: null, visibility: 3, timeCreated: Math.floor(NOW.getTime() / 1000) - 3000 * 86400, countryCode: "SE", profileConfigured: true, ...over },
  bans: { steamId, communityBanned: false, vacBanned: false, numberOfVacBans: 0, daysSinceLastBan: 0, numberOfGameBans: 0, economyBan: "none" },
});

/** Bodies shaped like the live Steam responses (verified against the real API), with synthetic values. */
const PUBLIC_BODIES: Record<string, { status: number; body: unknown }> = {
  "/IPlayerService/GetSteamLevel/v1/": { status: 200, body: { response: { player_level: 22 } } },
  "/IPlayerService/GetOwnedGames/v1/": { status: 200, body: { response: { game_count: 375, games: [{ appid: 10, playtime_forever: 0 }, { appid: 730, playtime_forever: 37800, playtime_2weeks: 600 }] } } },
  "/ISteamUser/GetFriendList/v1/": { status: 200, body: { friendslist: { friends: [{ steamid: "76561199990000901", relationship: "friend", friend_since: 0 }, { steamid: "76561199990000902", relationship: "friend", friend_since: 0 }, { steamid: "76561199990000903", relationship: "friend", friend_since: 0 }] } } },
  "/IPlayerService/GetBadges/v1/": { status: 200, body: { response: { badges: [{ badgeid: 13, level: 367, xp: 617 }, { badgeid: 66, level: 1, xp: 50 }], player_xp: 3657, player_level: 22 } } },
  "/ISteamUserStats/GetUserStatsForGame/v2/": { status: 200, body: { playerstats: { steamID: PUB, gameName: "Counter-Strike 2", stats: [{ name: "total_kills", value: 331 }, { name: "total_deaths", value: 225 }, { name: "total_kills_headshot", value: 77 }, { name: "total_wins", value: 41 }, { name: "total_rounds_played", value: 79 }, { name: "total_mvps", value: 8 }, { name: "total_shots_hit", value: 1195 }, { name: "total_shots_fired", value: 5012 }, { name: "total_matches_won", value: 4 }, { name: "total_matches_played", value: 16 }] } } },
};
/** What Steam really answers for a private profile. */
const PRIVATE_BODIES: Record<string, { status: number; body: unknown }> = {
  "/IPlayerService/GetSteamLevel/v1/": { status: 200, body: { response: {} } },
  "/IPlayerService/GetOwnedGames/v1/": { status: 200, body: { response: {} } },
  "/ISteamUser/GetFriendList/v1/": { status: 401, body: {} },
  "/IPlayerService/GetBadges/v1/": { status: 200, body: { response: {} } },
  "/ISteamUserStats/GetUserStatsForGame/v2/": { status: 400, body: {} },
};
function fetcherFor(bodies: Record<string, { status: number; body: unknown }>, log: { path: string; params: Record<string, string>; provider?: string }[] = []): ExtrasFetcher {
  return async (path, params, provider) => { log.push({ path, params, provider }); const r = bodies[path]; if (!r) throw new Error(`unexpected path ${path}`); return r; };
}
const NO_LEETIFY: LeetifyResult = { state: "none", fetchedAt: NOW.toISOString() };

beforeAll(cleanup);
afterAll(cleanup);
beforeEach(async () => { await cleanup(); clearLeetifyCache(); });

describe("parsers", () => {
  it("level / games / friends / badges / stats: real values", () => {
    expect(parseLevel(PUBLIC_BODIES["/IPlayerService/GetSteamLevel/v1/"])).toEqual({ state: "ok", value: 22 });
    expect(parseGames(PUBLIC_BODIES["/IPlayerService/GetOwnedGames/v1/"])).toEqual({ state: "ok", value: { count: 375, cs2: { totalMinutes: 37800, twoWeeksMinutes: 600 } } });
    expect(parseFriends(PUBLIC_BODIES["/ISteamUser/GetFriendList/v1/"])).toEqual({ state: "ok", value: 3 });
    expect(parseBadges(PUBLIC_BODIES["/IPlayerService/GetBadges/v1/"])).toEqual({ state: "ok", value: { count: 2, xp: 3657 } });
    expect(parseCs2Stats(PUBLIC_BODIES["/ISteamUserStats/GetUserStatsForGame/v2/"])).toEqual({ state: "ok", value: { kills: 331, deaths: 225, headshotKills: 77, roundsWon: 41, roundsPlayed: 79, matchesWon: 4, matchesPlayed: 16, mvps: 8, shotsHit: 1195, shotsFired: 5012 } });
  });
  it("private responses are 'not_shared', never zero", () => {
    expect(parseLevel(PRIVATE_BODIES["/IPlayerService/GetSteamLevel/v1/"])).toEqual({ state: "not_shared" });
    expect(parseGames(PRIVATE_BODIES["/IPlayerService/GetOwnedGames/v1/"])).toEqual({ state: "not_shared" });
    expect(parseFriends(PRIVATE_BODIES["/ISteamUser/GetFriendList/v1/"])).toEqual({ state: "not_shared" });
    expect(parseBadges(PRIVATE_BODIES["/IPlayerService/GetBadges/v1/"])).toEqual({ state: "not_shared" });
    expect(parseCs2Stats(PRIVATE_BODIES["/ISteamUserStats/GetUserStatsForGame/v2/"])).toEqual({ state: "not_shared" });
    expect(parseCs2Stats({ status: 403, body: {} })).toEqual({ state: "not_shared" });
  });
  it("garbage and server errors are 'unavailable'", () => {
    for (const parse of [parseLevel, parseGames, parseFriends, parseBadges, parseCs2Stats]) {
      expect(parse({ status: 200, body: null }).state, parse.name).not.toBe("ok");
      expect(parse({ status: 502, body: { response: { player_level: 5 } } })).toEqual({ state: "unavailable" });
    }
    expect(parseLevel({ status: 200, body: "<html>" })).toEqual({ state: "unavailable" });
    expect(parseFriends({ status: 200, body: {} })).toEqual({ state: "unavailable" });
  });
  it("missing stat names stay null; CS2 not listed and hidden playtime are distinguished", () => {
    expect(parseCs2Stats({ status: 200, body: { playerstats: { stats: [{ name: "total_kills", value: 5 }] } } })).toMatchObject({ state: "ok", value: { kills: 5, deaths: null, shotsFired: null } });
    const notListed = parseGames({ status: 200, body: { response: { game_count: 4, games: [{ appid: 10, playtime_forever: 50 }] } } });
    expect(notListed).toEqual({ state: "ok", value: { count: 4, cs2: null } });
    expect(knownCs2Minutes(notListed)).toBe(0);
    // listed with 0 minutes can simply be hidden playtime → unknown, not "0 hours"
    expect(knownCs2Minutes(parseGames({ status: 200, body: { response: { game_count: 4, games: [{ appid: 730, playtime_forever: 0 }] } } }))).toBeNull();
    expect(knownCs2Minutes({ state: "not_shared" })).toBeNull();
  });
});

describe("fetchSteamExtras", () => {
  it("makes the five documented calls in parallel with the right parameters", async () => {
    const log: { path: string; params: Record<string, string>; provider?: string }[] = [];
    const x = await fetchSteamExtras(PUB, fetcherFor(PUBLIC_BODIES, log), NOW);
    expect(log.map((l) => l.path).sort()).toEqual(Object.keys(PUBLIC_BODIES).sort());
    expect(log.every((l) => l.params.steamid === PUB)).toBe(true);
    expect(log.find((l) => l.path.includes("GetOwnedGames"))!.params).toMatchObject({ include_played_free_games: "1", include_appinfo: "0" });
    expect(log.find((l) => l.path.includes("GetUserStatsForGame"))!).toMatchObject({ params: { appid: "730" }, provider: "steam_stats" });
    expect(x.fetchedAt).toBe(NOW.toISOString());
    expect(x.friends).toEqual({ state: "ok", value: 3 });
    // the friend list itself is never kept
    expect(JSON.stringify(x)).not.toContain("76561199990000901");
  });
  it("tolerates individual failures", async () => {
    const f: ExtrasFetcher = async (path, params, provider) => {
      if (path.includes("GetSteamLevel")) throw new Error("timeout");
      if (path.includes("GetBadges")) return { status: 500, body: null };
      return fetcherFor(PUBLIC_BODIES)(path, params, provider);
    };
    const x = await fetchSteamExtras(PUB, f, NOW);
    expect(x.steamLevel).toEqual({ state: "unavailable" });
    expect(x.badges).toEqual({ state: "unavailable" });
    expect(x.games.state).toBe("ok");
    expect(x.cs2Stats.state).toBe("ok");
  });
  it("live fetcher: only api.steampowered.com, key in the query, 4xx privacy answers handled", async () => {
    const prev = process.env.STEAM_API_KEY;
    process.env.STEAM_API_KEY = "TESTKEY0123456789";
    const urls: URL[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const u = new URL(String(input));
      urls.push(u);
      const r = PRIVATE_BODIES[u.pathname];
      return new Response(JSON.stringify(r.body), { status: r.status });
    });
    try {
      const x = await fetchSteamExtras(PRIV);
      expect(urls).toHaveLength(5);
      expect(urls.every((u) => u.origin === "https://api.steampowered.com" && u.searchParams.get("steamid") === PRIV && u.searchParams.get("key") === "TESTKEY0123456789")).toBe(true);
      expect([x.steamLevel, x.games, x.friends, x.badges, x.cs2Stats].every((d) => d.state === "not_shared")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
      if (prev === undefined) delete process.env.STEAM_API_KEY; else process.env.STEAM_API_KEY = prev;
    }
  });
});

describe("getSteamExtras cache", () => {
  it("caches for 15 minutes in the existing SteamProfileCache table, then refetches", async () => {
    const log: { path: string; params: Record<string, string> }[] = [];
    const fetcher = fetcherFor(PUBLIC_BODIES, log);
    const a = await getSteamExtras(PUB, { fetcher, now: NOW });
    expect(a.fromCache).toBe(false);
    expect(log).toHaveLength(5);
    const b = await getSteamExtras(PUB, { fetcher, now: new Date(NOW.getTime() + 14 * 60_000) });
    expect(b.fromCache).toBe(true);
    expect(b.fetchedAt).toBe(NOW.toISOString());
    expect(b.steamLevel).toEqual(a.steamLevel);
    expect(log).toHaveLength(5);
    const c = await getSteamExtras(PUB, { fetcher, now: new Date(NOW.getTime() + 16 * 60_000) });
    expect(c.fromCache).toBe(false);
    expect(log).toHaveLength(10);
    const row = await db.steamProfileCache.findUnique({ where: { steamId: `insights:${PUB}` } });
    expect(row?.bans).toBeNull();
    expect(await db.steamProfileCache.findUnique({ where: { steamId: PUB } })).toBeNull(); // the profile cache row is untouched
  });
  it("a result with a failed call is only reused for 2 minutes", async () => {
    let fail = true;
    const log: unknown[] = [];
    const fetcher: ExtrasFetcher = async (path, params, provider) => { log.push(path); if (fail && path.includes("GetSteamLevel")) throw new Error("boom"); return fetcherFor(PUBLIC_BODIES)(path, params, provider); };
    expect((await getSteamExtras(PUB, { fetcher, now: NOW })).steamLevel.state).toBe("unavailable");
    fail = false;
    expect((await getSteamExtras(PUB, { fetcher, now: new Date(NOW.getTime() + 60_000) })).fromCache).toBe(true);
    const later = await getSteamExtras(PUB, { fetcher, now: new Date(NOW.getTime() + 3 * 60_000) });
    expect(later.fromCache).toBe(false);
    expect(later.steamLevel).toEqual({ state: "ok", value: 22 });
  });
  it("rejects invalid ids before any I/O", async () => {
    await expect(getSteamExtras("insights:1", { fetcher: fetcherFor(PUBLIC_BODIES) })).rejects.toThrow("invalid SteamID64");
  });
});

describe("getPlayerInsights (merge + score)", () => {
  it("public profile: full data, high confidence, performance stats not passed to the score", async () => {
    const p = profile(PUB);
    const x = (await getPlayerInsights(p, { fetcher: fetcherFor(PUBLIC_BODIES), leetify: NO_LEETIFY, now: NOW }))!;
    expect(x.cs2Stats.state).toBe("ok");
    expect(x.leetify.state).toBe("none");
    // 50 +10 no bans +12 age(3000d) +6 level 22 +7 (630 h) +5 games +0 friends(3) +1 +2 = 93
    expect(x.trust).toMatchObject({ score: 93, band: "established", confidence: "high", missing: [] });
    const input = trustInput(p, x, NO_LEETIFY);
    expect(Object.keys(input).sort()).toEqual(["accountCreated", "bans", "cs2Minutes", "friendCount", "gamesOwned", "matchHistory", "profileConfigured", "steamLevel", "visibility"]);
    expect(input.matchHistory).toBeNull();
  });
  it("private profile: everything 'not_shared', no number, missing data listed", async () => {
    const p = profile(PRIV, { visibility: 1, timeCreated: null, countryCode: null });
    const x = (await getPlayerInsights(p, { fetcher: fetcherFor(PRIVATE_BODIES), leetify: NO_LEETIFY, now: NOW }))!;
    expect([x.steamLevel, x.games, x.friends, x.badges, x.cs2Stats].every((d) => d.state === "not_shared")).toBe(true);
    expect(x.trust.score).toBeNull();
    expect(x.trust.bandLabel).toBe("Not enough public data for a score");
    expect(x.trust.missing).toEqual(["Account age", "Steam level", "CS2 playtime", "Games owned", "Friend count"]);
  });
  it("Leetify: only match count and listed bans reach the score; a private Leetify profile contributes nothing", async () => {
    const p = profile(PUB);
    const lp = { name: "x", profileUrl: "https://leetify.com/app/profile/" + PUB, winrate: 0.99, totalMatches: 1278, firstMatchDate: "2020-01-15T16:43:05.000Z", bans: [], ranks: { leetify: 9, premier: 35000, faceit: 10, faceitElo: 4000, wingman: 18, renown: null, competitive: [] }, rating: { aim: 100, positioning: 100, utility: 100 }, stats: { reactionTimeMs: 100, preaim: 0.5, accuracyHead: 90, accuracyEnemySpotted: 90, sprayAccuracy: 90, counterStrafing: 99 }, recentMatches: [] };
    const ok: LeetifyResult = { state: "ok", fetchedAt: NOW.toISOString(), profile: lp };
    const withL = (await getPlayerInsights(p, { fetcher: fetcherFor(PUBLIC_BODIES), leetify: ok, now: NOW }))!;
    expect(trustInput(p, withL, ok).matchHistory).toEqual({ totalMatches: 1278, firstMatchDate: "2020-01-15T16:43:05.000Z", bans: [] });
    expect(withL.trust.score).toBe(97); // 93 + 4 for 200+ matches; the extreme performance numbers change nothing
    const weak: LeetifyResult = { state: "ok", fetchedAt: NOW.toISOString(), profile: { ...lp, winrate: 0.01, rating: { aim: 1, positioning: 1, utility: 1 }, stats: { ...lp.stats, reactionTimeMs: 1500, accuracyHead: 1 } } };
    expect((await getPlayerInsights(p, { fetcher: fetcherFor(PUBLIC_BODIES), leetify: weak, now: NOW }))!.trust).toEqual(withL.trust);
    const priv = (await getPlayerInsights(p, { fetcher: fetcherFor(PUBLIC_BODIES), leetify: { state: "private", fetchedAt: NOW.toISOString() }, now: NOW }))!;
    expect(priv.trust.score).toBe(93);
  });
  it("returns null when there is no profile", async () => {
    expect(await getPlayerInsights({ ...profile(PUB), summary: null, unavailable: "not_found" }, { fetcher: fetcherFor(PUBLIC_BODIES), leetify: NO_LEETIFY })).toBeNull();
  });
});

describe("lookup() wiring", () => {
  const prevKey = process.env.STEAM_API_KEY;
  let hosts: string[] = [];
  beforeEach(async () => {
    hosts = [];
    process.env.STEAM_API_KEY = "TESTKEY0123456789";
    await db.setting.upsert({ where: { key: "flag.leetify" }, create: { key: "flag.leetify", value: true }, update: { value: true } });
    invalidateSettings();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const u = new URL(String(input));
      hosts.push(u.hostname);
      if (u.hostname === "api-public.cs-prod.leetify.com") return new Response("Not Found", { status: 404 });
      if (u.hostname !== "api.steampowered.com") throw new Error(`unexpected outbound host ${u.hostname}`);
      if (u.pathname === "/ISteamUser/GetPlayerSummaries/v2/") return Response.json({ response: { players: [{ steamid: LOOK, personaname: "insights-lookup", profileurl: "x", communityvisibilitystate: 3, profilestate: 1, timecreated: 1100000000, loccountrycode: "se" }] } });
      if (u.pathname === "/ISteamUser/GetPlayerBans/v1/") return Response.json({ players: [{ SteamId: LOOK, CommunityBanned: false, VACBanned: false, NumberOfVACBans: 0, DaysSinceLastBan: 0, NumberOfGameBans: 0, EconomyBan: "none" }] });
      const r = PUBLIC_BODIES[u.pathname];
      return new Response(JSON.stringify(r.body), { status: r.status });
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); if (prevKey === undefined) delete process.env.STEAM_API_KEY; else process.env.STEAM_API_KEY = prevKey; });

  it("attaches insights only when asked, and serves the second lookup from cache", async () => {
    const plain = await lookup(LOOK);
    expect(plain.ok && plain.profile.insights).toBeUndefined();
    expect(hosts).toHaveLength(2);
    const r = await lookup(LOOK, { insights: true });
    if (!r.ok) throw new Error("lookup failed");
    expect(r.profile.summary).toMatchObject({ profileConfigured: true, countryCode: "SE" });
    expect(r.profile.insights).toMatchObject({ fromCache: false, steamLevel: { state: "ok", value: 22 }, leetify: { state: "none" }, trust: { band: "established", confidence: "high" } });
    expect(hosts.filter((h) => h === "api.steampowered.com")).toHaveLength(7);
    expect(hosts.filter((h) => h === "api-public.cs-prod.leetify.com")).toHaveLength(1);
    const again = await lookup(LOOK, { insights: true });
    expect(again.ok && again.profile.insights?.fromCache).toBe(true);
    expect(hosts).toHaveLength(8); // nothing new was fetched
  });
});
