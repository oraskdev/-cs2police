import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearLeetifyCache, fetchLeetifyProfile, getLeetify, LEETIFY_RECENT_MATCHES, parseLeetifyProfile } from "@/lib/leetify";
import { invalidateSettings } from "@/lib/settings";
import { db } from "@/lib/db";

const ID = "76561198027016127";
/** Shape copied from a real GET /v3/profile response (values are from that response; teammates synthetic). */
const SAMPLE = {
  privacy_mode: "public", winrate: 0.3793, total_matches: 1278, first_match_date: "2020-01-15T16:43:05.000Z", name: "zipeL", bans: [], steam64_id: ID, id: "d4426c07-6bc6-492c-8fc3-b4a9e34afe29",
  ranks: { leetify: -0.47, premier: null, faceit: null, faceit_elo: 2026, wingman: 11, renown: null, competitive: [{ map_name: "de_dust2", rank: 7 }, { map_name: "de_train", rank: 0 }, { map_name: "de_mirage", rank: 8 }] },
  rating: { aim: 54.3795, positioning: 44.8283, utility: 42.3263, clutch: 0.0609, opening: -0.0011, ct_leetify: -0.0028, t_leetify: -0.0065 },
  stats: { accuracy_enemy_spotted: 33.2793, accuracy_head: 18.0484, counter_strafing_good_shots_ratio: 69.5573, preaim: 10.4738, reaction_time_ms: 619.7592, spray_accuracy: 36.6795 },
  recent_matches: Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, finished_at: `2026-08-${String(25 - i).padStart(2, "0")}T00:08:46.000Z`, data_source: "matchmaking", outcome: i % 3 === 0 ? "tie" : i % 3 === 1 ? "loss" : "win", rank: 8, rank_type: 12, map_name: "de_mirage", leetify_rating: 0.0153, score: [12, 12], preaim: 7.49, reaction_time_ms: 469 })),
  recent_teammates: [{ steam64_id: "76561190000000001", recent_matches_count: 5 }],
};

let calls: { url: string; headers: Record<string, string> }[] = [];
let respond: () => Promise<Response> | Response;
const jsonRes = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(async () => {
  calls = [];
  clearLeetifyCache();
  await db.setting.upsert({ where: { key: "flag.leetify" }, create: { key: "flag.leetify", value: true }, update: { value: true } });
  invalidateSettings();
  delete process.env.LEETIFY_API_KEY;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return respond();
  });
});
afterEach(async () => { vi.unstubAllGlobals(); delete process.env.LEETIFY_API_KEY; await db.setting.deleteMany({ where: { key: "flag.leetify" } }); invalidateSettings(); });

describe("parseLeetifyProfile", () => {
  it("keeps Leetify's values unchanged and drops other players", () => {
    const p = parseLeetifyProfile(SAMPLE, ID)!;
    expect(p.privacy).toBe("public");
    expect(p.profile).toMatchObject({
      name: "zipeL", winrate: 0.3793, totalMatches: 1278, firstMatchDate: "2020-01-15T16:43:05.000Z", bans: [], profileUrl: `https://leetify.com/app/profile/${ID}`,
      ranks: { leetify: -0.47, premier: null, faceit: null, faceitElo: 2026, wingman: 11, competitive: [{ map: "de_dust2", rank: 7 }, { map: "de_mirage", rank: 8 }] },
      rating: { aim: 54.3795, positioning: 44.8283, utility: 42.3263 },
      stats: { reactionTimeMs: 619.7592, preaim: 10.4738, accuracyHead: 18.0484, accuracyEnemySpotted: 33.2793, sprayAccuracy: 36.6795, counterStrafing: 69.5573 },
    });
    expect(p.profile.recentMatches).toHaveLength(LEETIFY_RECENT_MATCHES);
    expect(p.profile.recentMatches[0]).toEqual({ finishedAt: "2026-08-25T00:08:46.000Z", source: "matchmaking", outcome: "tie", map: "de_mirage", score: [12, 12] });
    expect(JSON.stringify(p.profile)).not.toContain("76561190000000001");
  });
  it("reads platform bans", () => {
    const p = parseLeetifyProfile({ ...SAMPLE, bans: [{ platform: "faceit", platform_nickname: "x", banned_since: "2025-03-01T00:00:00.000Z" }, { nope: 1 }] }, ID)!;
    expect(p.profile.bans).toEqual([{ platform: "faceit", since: "2025-03-01T00:00:00.000Z" }]);
  });
  it("rejects bodies that are not a profile for this SteamID", () => {
    expect(parseLeetifyProfile(null, ID)).toBeNull();
    expect(parseLeetifyProfile("Not Found", ID)).toBeNull();
    expect(parseLeetifyProfile({ name: "x" }, ID)).toBeNull();
    expect(parseLeetifyProfile({ ...SAMPLE, steam64_id: "76561190000000002" }, ID)).toBeNull();
  });
  it("turns missing or malformed fields into null, never zero", () => {
    const p = parseLeetifyProfile({ privacy_mode: "public", winrate: "0.5", total_matches: null, ranks: "x", rating: [], stats: { reaction_time_ms: "fast" }, recent_matches: [{ finished_at: "nope" }, { finished_at: "2026-01-01T00:00:00Z", score: [1, "2"], outcome: "won", map_name: "<b>x</b>" }] }, ID)!;
    expect(p.profile).toMatchObject({ winrate: null, totalMatches: null, ranks: { premier: null, competitive: [] }, rating: { aim: null }, stats: { reactionTimeMs: null } });
    expect(p.profile.recentMatches).toEqual([{ finishedAt: "2026-01-01T00:00:00.000Z", source: null, outcome: null, map: null, score: null }]);
  });
});

describe("fetchLeetifyProfile", () => {
  it("200: returns the profile, calling only the fixed Leetify host without a key header", async () => {
    respond = () => jsonRes(SAMPLE);
    const r = await fetchLeetifyProfile(ID);
    expect(r.state).toBe("ok");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`https://api-public.cs-prod.leetify.com/v3/profile?steam64_id=${ID}`);
    expect(calls[0].headers._leetify_key).toBeUndefined();
  });
  it("sends the optional API key in the _leetify_key header only when configured", async () => {
    process.env.LEETIFY_API_KEY = "test-leetify-key";
    respond = () => jsonRes(SAMPLE);
    await fetchLeetifyProfile(ID);
    expect(calls[0].headers._leetify_key).toBe("test-leetify-key");
    expect(calls[0].url).not.toContain("test-leetify-key");
  });
  it("404: the player has no Leetify profile", async () => {
    respond = () => new Response("Not Found", { status: 404 });
    expect((await fetchLeetifyProfile(ID)).state).toBe("none");
  });
  it("non-public privacy mode: keeps nothing from the response", async () => {
    respond = () => jsonRes({ ...SAMPLE, privacy_mode: "private" });
    const r = await fetchLeetifyProfile(ID);
    expect(r.state).toBe("private");
    expect(Object.keys(r).sort()).toEqual(["fetchedAt", "state"]);
  });
  it("malformed body, other errors and timeouts become 'unavailable' without throwing", async () => {
    respond = () => jsonRes("<html>oops</html>");
    expect((await fetchLeetifyProfile(ID)).state).toBe("unavailable");
    respond = () => jsonRes({ error: "nope" }, 401);
    expect((await fetchLeetifyProfile(ID)).state).toBe("unavailable");
    respond = () => jsonRes({}, 500);
    expect((await fetchLeetifyProfile(ID)).state).toBe("unavailable");
    respond = () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };
    expect((await fetchLeetifyProfile(ID)).state).toBe("unavailable");
  });
});

describe("getLeetify (cache + kill switch)", () => {
  it("caches results, including 404s, in memory", async () => {
    respond = () => jsonRes(SAMPLE);
    const a = await getLeetify(ID);
    const b = await getLeetify(ID);
    expect(a.state).toBe("ok");
    expect(b).toBe(a);
    expect(calls).toHaveLength(1);
    respond = () => new Response("Not Found", { status: 404 });
    expect((await getLeetify("76561197960287930")).state).toBe("none");
    expect((await getLeetify("76561197960287930")).state).toBe("none");
    expect(calls).toHaveLength(2);
  });
  it("never writes Leetify data to the database", async () => {
    respond = () => jsonRes(SAMPLE);
    await getLeetify(ID);
    expect(await db.steamProfileCache.count({ where: { steamId: { contains: ID } } })).toBe(0);
  });
  it("flag.leetify off: Leetify is not contacted", async () => {
    await db.setting.upsert({ where: { key: "flag.leetify" }, create: { key: "flag.leetify", value: false }, update: { value: false } });
    invalidateSettings();
    expect(await getLeetify(ID)).toEqual({ state: "disabled" });
    expect(calls).toHaveLength(0);
  });
  it("rejects anything that is not a SteamID64", async () => {
    await expect(getLeetify("../../etc")).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});
