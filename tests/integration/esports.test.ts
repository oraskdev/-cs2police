import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures } from "@/lib/predictions/fixtures";
import { toViews } from "@/lib/esports/data";
import { db } from "@/lib/db";
import { breakerReport } from "@/lib/usage";
import { readStatus, syncMatches, syncTeams, syncTournaments } from "@/lib/esports/sync";
import { calendarData, hubData, teamDetail, tournamentDetail } from "@/lib/esports/data";
import { sitemapUrls } from "@/lib/sitemap";
import { handlers } from "@/lib/jobs/handlers";
import { DEFAULT_SCHEDULES } from "@/lib/jobs/queue";
import {
  MATCHES_PAST, MATCHES_RUNNING, MATCHES_UPCOMING, MATCH_UPCOMING, T1, T3, TEAMS_BY_ID, TOURNAMENTS_PAST, TOURNAMENTS_RUNNING, TOURNAMENTS_UPCOMING,
} from "../fixtures/pandascore";

// Never a real token: every outbound call in this file is answered by the stub below.
const TOKEN = "TEST-PANDASCORE-TOKEN-NOT-REAL";
const NOW = new Date(Date.UTC(2026, 11, 9, 18, 0, 0));

type Answer = unknown[] | number | "garbage";
const world: Record<string, Answer> = {};
let calls: { url: URL; auth: string | null }[] = [];

function reset() {
  Object.assign(world, {
    "/csgo/matches/upcoming": MATCHES_UPCOMING, "/csgo/matches/running": MATCHES_RUNNING, "/csgo/matches/past": MATCHES_PAST,
    "/csgo/tournaments/upcoming": TOURNAMENTS_UPCOMING, "/csgo/tournaments/running": TOURNAMENTS_RUNNING, "/csgo/tournaments/past": TOURNAMENTS_PAST,
    "/csgo/teams": TEAMS_BY_ID,
  });
  calls = [];
  breakerReport("pandascore", true);
}

const allMatchEndpoints = (a: Answer) => { for (const k of ["/csgo/matches/upcoming", "/csgo/matches/running", "/csgo/matches/past"]) world[k] = a; };

async function cleanup() {
  await db.esportsMatch.deleteMany({ where: { id: { gte: 9900000, lt: 10000000 } } });
  await db.esportsTournament.deleteMany({ where: { id: { gte: 9900000, lt: 10000000 } } });
  await db.esportsTeam.deleteMany({ where: { id: { gte: 9900000, lt: 10000000 } } });
  await db.setting.deleteMany({ where: { key: { startsWith: "esports.status." } } });
}

beforeAll(async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname !== "api.pandascore.co") throw new Error(`unexpected outbound host ${url.hostname}`);
    const auth = new Headers(init?.headers).get("authorization");
    calls.push({ url, auth });
    if (auth !== `Bearer ${TOKEN}`) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    const a = world[url.pathname];
    if (a === undefined) return new Response("{}", { status: 404 });
    if (typeof a === "number") return new Response(JSON.stringify({ error: "x" }), { status: a });
    if (a === "garbage") return new Response("<html>oops</html>", { status: 200, headers: { "content-type": "text/html" } });
    let body = a;
    if (url.pathname === "/csgo/teams") {
      const ids = (url.searchParams.get("filter[id]") ?? "").split(",").map(Number);
      body = (a as { id: number }[]).filter((t) => ids.includes(t.id));
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  await cleanup();
});
afterAll(async () => { await cleanup(); vi.unstubAllGlobals(); delete process.env.PANDASCORE_API_TOKEN; });
beforeEach(async () => { reset(); await cleanup(); process.env.PANDASCORE_API_TOKEN = TOKEN; });

describe("esports sync jobs", () => {
  it("are registered as recurring jobs (30 min matches, 6 h tournaments and teams)", () => {
    const s = Object.fromEntries(DEFAULT_SCHEDULES.map((x) => [x.type, x.intervalSec]));
    expect(s["esports.matches"]).toBe(1800);
    expect(s["esports.tournaments"]).toBe(21600);
    expect(s["esports.teams"]).toBe(21600);
    for (const k of ["esports.matches", "esports.tournaments", "esports.teams"]) expect(handlers[k]).toBeTypeOf("function");
  });

  it("without a token: makes no request, records the attempt and does not throw", async () => {
    delete process.env.PANDASCORE_API_TOKEN;
    const r = await syncMatches();
    expect(r).toEqual({ skipped: "PANDASCORE_API_TOKEN not configured" });
    expect(calls).toHaveLength(0);
    const st = await readStatus("matches");
    expect(st.lastAttemptAt).not.toBeNull();
    expect(st.lastSuccessAt).toBeNull();
    expect(st.failure).toMatch(/not configured/);
  });

  it("stores matches, CS2-filtered with a Bearer token, and creates team rows from opponents", async () => {
    const r = await syncMatches();
    expect(r).toMatchObject({ written: 4, dropped: 1 });
    expect(calls.length).toBe(3);
    for (const c of calls) {
      expect(c.auth).toBe(`Bearer ${TOKEN}`);
      expect(c.url.searchParams.get("filter[videogame_title]")).toBe("cs-2");
      expect(c.url.searchParams.get("page[size]")).toBe("100");
      expect(c.url.search).not.toContain(TOKEN);
    }
    const m = await db.esportsMatch.findUniqueOrThrow({ where: { id: MATCH_UPCOMING.id } });
    expect(m.streams).toEqual([{ url: "https://www.twitch.tv/fixture_official", language: "en", main: true }]);
    expect(m.teamIds).toEqual([T1.id, 9900002]);
    expect(await db.esportsTeam.count({ where: { id: { gte: 9900000, lt: 10000000 } } })).toBe(3);
    const st = await readStatus("matches");
    expect(st.lastSuccessAt).not.toBeNull();
    expect(st.recordsUpdated).toBe(4);
    expect(st.failure).toBeNull();
    expect(st.endpoints).toEqual({ "matches/running": "ok", "matches/upcoming": "ok", "matches/past": "ok" });
  });

  it("never overwrites stored data with an empty, failed or invalid response", async () => {
    await syncMatches();
    const before = await db.esportsMatch.findMany({ where: { id: { gte: 9900000, lt: 10000000 } }, orderBy: { id: "asc" } });

    // 1. Empty lists: nothing is deleted or blanked (the provider did answer, so it counts as a success).
    allMatchEndpoints([]);
    await syncMatches();
    const good = await readStatus("matches");
    expect(good.recordsUpdated).toBe(0);
    // 2. Provider down (5xx after retries): the job throws for backoff, nothing changes.
    reset(); allMatchEndpoints(503);
    await expect(syncMatches()).rejects.toThrow(/pandascore matches/);
    // 3. Non-JSON body and 4. every item invalid (schema drift): treated as failures.
    reset(); allMatchEndpoints("garbage");
    await expect(syncMatches()).rejects.toThrow();
    reset(); allMatchEndpoints([{ id: "x" }, { nope: true }]);
    await expect(syncMatches()).rejects.toThrow();

    const after = await db.esportsMatch.findMany({ where: { id: { gte: 9900000, lt: 10000000 } }, orderBy: { id: "asc" } });
    expect(after.map(({ updatedAt: _u, fetchedAt: _f, ...r }) => r)).toEqual(before.map(({ updatedAt: _u, fetchedAt: _f, ...r }) => r));
    const st = await readStatus("matches");
    expect(st.failure).toMatch(/invalid_body/);
    // Failures keep the last success and only move the attempt time.
    expect(st.lastSuccessAt).toBe(good.lastSuccessAt);
    expect(st.recordsUpdated).toBe(0);
    expect(Date.parse(st.lastAttemptAt!)).toBeGreaterThanOrEqual(Date.parse(st.lastSuccessAt!));
  });

  it("keeps non-empty team lists when an update has none, and ignores older copies", async () => {
    await syncMatches();
    reset();
    world["/csgo/matches/upcoming"] = [{ ...MATCH_UPCOMING, opponents: [], results: [], streams_list: [], modified_at: new Date(Date.now()).toISOString() }];
    await syncMatches();
    const m = await db.esportsMatch.findUniqueOrThrow({ where: { id: MATCH_UPCOMING.id } });
    expect((m.opponents as unknown[]).length).toBe(2);
    expect((m.streams as unknown[]).length).toBe(1);
    expect(m.teamIds).toHaveLength(2);

    reset();
    world["/csgo/matches/upcoming"] = [{ ...MATCH_UPCOMING, name: "Stale copy", modified_at: "2020-01-01T00:00:00Z" }];
    await syncMatches();
    expect((await db.esportsMatch.findUniqueOrThrow({ where: { id: MATCH_UPCOMING.id } })).name).not.toBe("Stale copy");
  });

  it("handles 401/403 per endpoint: other endpoints still update, no retry storm", async () => {
    world["/csgo/matches/past"] = 403;
    const r = await syncMatches();
    expect(r).toMatchObject({ written: 3, partial: "matches/past: forbidden" });
    expect(calls.filter((c) => c.url.pathname === "/csgo/matches/past")).toHaveLength(1);
    const st = await readStatus("matches");
    expect(st.endpoints["matches/past"]).toBe("forbidden");

    reset(); await cleanup();
    process.env.PANDASCORE_API_TOKEN = "WRONG-TOKEN";
    const r2 = await syncMatches();
    expect(r2).toEqual({ failed: expect.stringMatching(/unauthorized/) });
    expect(await db.esportsMatch.count({ where: { id: { gte: 9900000, lt: 10000000 } } })).toBe(0);
  });

  it("stores tournaments and rosters without blanking a stored roster", async () => {
    await syncMatches();
    expect(await syncTournaments()).toMatchObject({ written: 2 });
    const t = await db.esportsTournament.findUniqueOrThrow({ where: { id: 9906001 } });
    expect(t).toMatchObject({ tier: "a", prizepool: "250000 United States Dollar", eventType: "offline", leagueName: "Fixture League", serieName: "Season 1 2026" });
    expect((t.teams as unknown[]).length).toBe(3);

    await db.esportsTeam.update({ where: { id: T3.id }, data: { players: [{ id: 1, name: "kept", firstName: null, lastName: null, nationality: null, role: null }] } });
    expect(await syncTeams()).toMatchObject({ written: 3 });
    const wolves = await db.esportsTeam.findUniqueOrThrow({ where: { id: T1.id } });
    expect((wolves.players as { name: string }[]).map((p) => p.name)).toEqual(["fxalpha", "fxbravo"]);
    const comets = await db.esportsTeam.findUniqueOrThrow({ where: { id: T3.id } });
    expect((comets.players as { name: string }[]).map((p) => p.name)).toEqual(["kept"]);

    // A failed tournaments refresh leaves the stored ones in place.
    reset(); for (const k of ["/csgo/tournaments/upcoming", "/csgo/tournaments/running", "/csgo/tournaments/past"]) world[k] = 500;
    await expect(syncTournaments()).rejects.toThrow();
    expect(await db.esportsTournament.count({ where: { id: { gte: 9900000, lt: 10000000 } } })).toBe(2);
  });
});

describe("esports pages data and indexability", () => {
  beforeEach(async () => { await syncMatches(); await syncTournaments(); await syncTeams(); });

  it("shows each team's own score first and ignores forfeits in the public match comparison", async () => {
    const where = { id: 9907003 };
    await db.esportsMatch.update({ where, data: {
      endAt: new Date(Date.now() - 3600000),
      results: [{ teamId: T3.id, score: 1 }, { teamId: T1.id, score: 2 }],
    } });
    const comparison = async () => (await fixtures([{
      matchId: 9907999, beginAt: new Date(Date.now() + 3600000).toISOString(),
      teams: [{ id: "t" + T3.id, name: T3.name }, { id: "t" + T1.id, name: T1.name }],
      competition: "Fixture", format: "Bo3", status: "upcoming",
    }]))[0].teams;
    const [first, second] = await comparison();
    expect(first.series).toMatchObject([{ opponent: T1.name, score: "1–2", win: false }]);
    expect(second.series).toMatchObject([{ opponent: T3.name, score: "2–1", win: true }]);
    await db.esportsMatch.update({ where, data: { forfeit: true } });
    expect((await comparison()).every(team => !team.series.length)).toBe(true);
  });

  it("links only future fixtures inside the prediction window, even while a delayed game is still scheduled", async () => {
    const where = { id: MATCH_UPCOMING.id };
    for (const [hours, expected] of [[-1, false], [1, true], [24 * 22, false]] as const) {
      const match = await db.esportsMatch.update({ where, data: { scheduledAt: new Date(Date.now() + hours * 3600000) } });
      const [view] = await toViews([match]);
      expect(!!view.predictionPreview).toBe(expected);
    }
  });

  it("splits live, upcoming and recent from the stored rows", async () => {
    const d = await hubData(NOW);
    expect(d.hasAnyData).toBe(true);
    expect(d.live.map((m) => m.id)).toContain(9907002);
    expect(d.upcoming.map((m) => m.id)).toEqual(expect.arrayContaining([9907001, 9907004]));
    expect(d.recent.map((m) => m.id)).toContain(9907003);
    const up = d.upcoming.find((m) => m.id === 9907001)!;
    expect(up.tournament.slug).toBe("cs-go-fixture-league-season-1-2026-playoffs");
    expect(up.opponents[0].href).toBe("/esports/teams/fixture-wolves");
    const cal = await calendarData(NOW);
    expect(cal.running.map((t) => t.id)).toContain(9906001);
    expect(cal.upcoming.map((t) => t.id)).toContain(9906002);
  });

  it("indexes only detail pages with enough data and lists only those in the sitemap", async () => {
    // The fixtures alone are thin (a few matches): with the raised thresholds they are noindex and not in the sitemap.
    expect((await tournamentDetail("cs-go-fixture-league-season-1-2026-playoffs"))!.indexable).toBe(false);
    expect((await teamDetail("fixture-comets"))!.indexable).toBe(false);
    expect((await sitemapUrls("esports")).map((u) => new URL(u.loc).pathname)).not.toContain("/esports/teams/fixture-comets");
    // Enough finished matches (six in the tournament, five or more per team) make them indexable.
    const pairs: [number, number][] = [[9900001, 9900002], [9900002, 9900003], [9900001, 9900003], [9900001, 9900002], [9900002, 9900003], [9900001, 9900003], [9900001, 9900002], [9900002, 9900003], [9900001, 9900003]];
    await db.esportsMatch.createMany({ data: pairs.map(([a, b], i) => ({
      id: 9907100 + i, name: `Fixture extra ${i}`, status: "finished", scheduledAt: new Date(NOW.getTime() - (i + 2) * 86400_000),
      tournamentId: 9906001, tournamentSlug: "cs-go-fixture-league-season-1-2026-playoffs", teamIds: [a, b], winnerId: a,
      opponents: [{ id: a }, { id: b }], results: [{ teamId: a, score: 2 }, { teamId: b, score: 1 }], fetchedAt: new Date(),
    })) });
    expect((await tournamentDetail("cs-go-fixture-league-season-1-2026-playoffs"))!.indexable).toBe(true);
    expect((await tournamentDetail("cs-go-fixture-cup-2027-closed-qualifier"))!.indexable).toBe(false);
    expect((await teamDetail("fixture-wolves"))!.indexable).toBe(true);
    await db.esportsTeam.create({ data: { id: 9900099, slug: "fixture-no-matches", name: "No Matches", fetchedAt: new Date() } });
    expect((await teamDetail("fixture-no-matches"))!.indexable).toBe(false);
    expect(await tournamentDetail("../etc/passwd")).toBeNull();

    const locs = (await sitemapUrls("esports")).map((u) => new URL(u.loc).pathname);
    expect(locs).toEqual(expect.arrayContaining(["/esports", "/esports/tournaments", "/esports/tournaments/cs-go-fixture-league-season-1-2026-playoffs", "/esports/teams/fixture-wolves", "/esports/teams/fixture-ravens", "/esports/teams/fixture-comets"]));
    expect(locs).not.toContain("/esports/tournaments/cs-go-fixture-cup-2027-closed-qualifier");
    expect(locs).not.toContain("/esports/teams/fixture-no-matches");
  });

  it("serves the calendar API from the database only", async () => {
    const { GET } = await import("@/app/api/esports/tournaments/route");
    calls = [];
    const res = await GET();
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    const body = await res.json();
    expect(body.available).toBe(true);
    expect([...body.running, ...body.upcoming, ...body.finished].some((t: { slug: string }) => t.slug === "cs-go-fixture-league-season-1-2026-playoffs")).toBe(true);
    expect(calls).toHaveLength(0);
  });
});
