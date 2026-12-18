import { describe, expect, it } from "vitest";
import { buildUrl, officialStreams, parseMatches, parseTeams, parseTournaments } from "@/lib/esports/pandascore";
import { matchRow } from "@/lib/esports/sync";
import { teamIndexable, toView, tournamentIndexable } from "@/lib/esports/data";
import { matchLd } from "@/lib/esports/ld";
import { tournamentTitle } from "@/lib/esports/format";
import { getTool, LIVE_TOOLS } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import {
  MATCHES_PAST, MATCHES_RUNNING, MATCHES_UPCOMING, MATCH_FINISHED, MATCH_UPCOMING, T1, T2, TEAMS_BY_ID, TOURNAMENTS_RUNNING, TOURNAMENTS_UPCOMING,
} from "../../fixtures/pandascore";

describe("PandaScore response parsing", () => {
  it("parses match lists, drops malformed items one by one and strips unused fields", () => {
    const r = parseMatches(MATCHES_UPCOMING)!;
    expect(r.dropped).toBe(1);
    expect(r.ok.map((m) => m.id)).toEqual([9907001, 9907004]);
    const m = r.ok[0];
    expect(m.status).toBe("not_started");
    expect(m.scheduled_at).toBeInstanceOf(Date);
    expect(m.begin_at).toBeNull();
    expect(m.tournament).toEqual({ id: 9906001, name: "Playoffs", slug: "cs-go-fixture-league-season-1-2026-playoffs", tier: "a" });
    expect(m.opponents?.map((o) => o.opponent.slug)).toEqual(["fixture-wolves", "fixture-ravens"]);
    // Paid / unused fields never survive parsing.
    for (const k of ["games", "live", "videogame", "detailed_stats", "winner", "original_scheduled_at"]) expect(m).not.toHaveProperty(k);
    expect(parseMatches(MATCHES_RUNNING)!.ok[0].status).toBe("running");
    expect(parseMatches(MATCHES_PAST)!.ok[0].winner_id).toBe(T1.id);
  });

  it("excludes football and other games in a mixed CS2 response", () => {
    const parsed = parseMatches([
      { ...MATCH_UPCOMING, sport: "football" },
      { ...MATCH_UPCOMING, videogame: { slug: "dota-2" } },
      { ...MATCH_UPCOMING, videogame_title: { slug: "cs-go" } },
      { ...MATCH_UPCOMING, videogame_title: { slug: "cs-2" } },
    ])!;
    expect(parsed.dropped).toBe(3);
    expect(parsed.ok).toHaveLength(1);
    expect(parsed.ok[0]).not.toHaveProperty("videogame_title");
  });

  it("rejects non-array bodies (error objects) instead of treating them as empty", () => {
    expect(parseMatches({ error: "Forbidden", message: "Access denied" })).toBeNull();
    expect(parseTournaments(null)).toBeNull();
    expect(parseTeams("<html>")).toBeNull();
  });

  it("keeps official streams only, https only", () => {
    const m = parseMatches([MATCH_UPCOMING])!.ok[0];
    expect(officialStreams(m)).toEqual([{ url: "https://www.twitch.tv/fixture_official", language: "en", main: true }]);
    const bad = parseMatches([{ ...MATCH_UPCOMING, streams_list: [{ raw_url: "javascript:alert(1)", official: true, main: true, language: "en" }, { raw_url: "http://insecure.example/x", official: true }] }])!.ok[0];
    expect(officialStreams(bad)).toEqual([]);
  });

  it("parses tournaments with embedded teams, tier and prize pool", () => {
    const [t] = parseTournaments(TOURNAMENTS_RUNNING)!.ok;
    expect(t.tier).toBe("a");
    expect(t.prizepool).toBe("250000 United States Dollar");
    expect(t.teams.map((x) => x.id)).toEqual([9900001, 9900002, 9900003]);
    expect(t.league?.name).toBe("Fixture League");
    expect(t.serie?.full_name).toBe("Season 1 2026");
    const [thin] = parseTournaments(TOURNAMENTS_UPCOMING)!.ok;
    expect(thin.teams).toEqual([]);
    expect(thin.prizepool).toBeNull();
    expect(thin.tier).toBe("unranked");
    // An unknown tier value is dropped, not stored.
    expect(parseTournaments([{ ...TOURNAMENTS_UPCOMING[0], tier: "legendary" }])!.ok[0].tier).toBeNull();
  });

  it("parses teams with the current roster only", () => {
    const r = parseTeams(TEAMS_BY_ID)!;
    expect(r.ok).toHaveLength(3);
    expect(r.ok[0].players.map((p) => p.name)).toEqual(["fxalpha", "fxbravo"]);
    expect(r.ok[0].players[0]).not.toHaveProperty("birthday");
    expect(r.ok[2].players).toEqual([]);
  });

  it("builds only api.pandascore.co CS2 URLs and never puts the token in the URL", () => {
    const u = new URL(buildUrl("/csgo/matches/upcoming", { "filter[videogame_title]": "cs-2", "page[size]": 100 }));
    expect(u.origin).toBe("https://api.pandascore.co");
    expect(u.pathname).toBe("/csgo/matches/upcoming");
    expect(u.search).not.toMatch(/token/i);
  });
});

describe("stored rows and views", () => {
  it("maps a match to a row with team ids, results and official streams", () => {
    const row = matchRow(parseMatches([MATCH_FINISHED])!.ok[0]);
    expect(row.teamIds).toEqual([9900001, 9900003]);
    expect(row.results).toEqual([{ teamId: 9900001, score: 2 }, { teamId: 9900003, score: 1 }]);
    expect(row.tier).toBe("a");
    expect(row.serieName).toBe("Season 1 2026");
  });

  it("hides stream links on finished matches and links teams only when their page exists", () => {
    const row = matchRow(parseMatches([MATCH_FINISHED])!.ok[0]);
    const stored = { id: 9907003, fetchedAt: new Date(), updatedAt: new Date(), ...row, opponents: row.opponents, results: row.results, streams: row.streams } as Parameters<typeof toView>[0];
    const v = toView(stored, new Map([[T1.id, T1.slug]]));
    expect(v.streams).toEqual([]);
    expect(v.opponents[0]).toMatchObject({ name: "Fixture Wolves", score: 2, winner: true, href: "/esports/teams/fixture-wolves" });
    expect(v.opponents[1].href).toBeNull();
    expect(v.bestOf).toBe(3);
  });

  it("emits SportsEvent JSON-LD only with a start time and known teams, without invented venues", () => {
    const row = matchRow(parseMatches([MATCH_UPCOMING])!.ok[0]);
    const v = toView({ id: 9907001, fetchedAt: new Date(), updatedAt: new Date(), ...row } as Parameters<typeof toView>[0], new Map([[T1.id, T1.slug], [T2.id, T2.slug]]));
    const ld = matchLd(v, { name: "Playoffs", path: "/esports/tournaments/x" })!;
    expect(ld["@type"]).toBe("SportsEvent");
    expect(ld.name).toBe("Fixture Wolves vs Fixture Ravens");
    expect(ld.competitor).toHaveLength(2);
    expect(ld.location).toEqual({ "@type": "VirtualLocation", url: "https://www.twitch.tv/fixture_official" });
    expect(matchLd({ ...v, at: null })).toBeNull();
    expect(matchLd({ ...v, opponents: [] })).toBeNull();
  });

  it("builds readable tournament titles without repeats", () => {
    expect(tournamentTitle({ leagueName: "Fixture League", serieName: "Season 1 2026", name: "Playoffs" })).toBe("Fixture League · Season 1 2026 · Playoffs");
    expect(tournamentTitle({ leagueName: "Cup", serieName: null, name: "cup" })).toBe("Cup");
  });
});

describe("indexability", () => {
  // Thresholds raised on purpose (thin-page cleanup): a tournament needs six matches and a team five before indexing.
  it("indexes a tournament only with at least six matches", () => {
    expect(tournamentIndexable({ teams: [] }, 0)).toBe(false);
    expect(tournamentIndexable({ teams: [{ id: 1 }, { id: 2 }] }, 0)).toBe(false); // teams alone are not enough
    expect(tournamentIndexable({ teams: [] }, 5)).toBe(false);
    expect(tournamentIndexable({ teams: [] }, 6)).toBe(true);
    expect(tournamentIndexable({ teams: null }, 6)).toBe(true);
  });
  it("indexes a team only with at least five matches", () => {
    expect(teamIndexable(1)).toBe(false);
    expect(teamIndexable(4)).toBe(false);
    expect(teamIndexable(5)).toBe(true);
  });
});

describe("cs2-tournament-calendar tool", () => {
  it("is live, has a component and honest data dependencies", () => {
    const t = getTool("cs2-tournament-calendar")!;
    expect(t.status).toBe("live");
    expect(LIVE_TOOLS).toContain(t);
    expect(TOOL_COMPONENTS[t.slug]).toBeDefined();
    expect(t.title.length).toBeGreaterThanOrEqual(40);
    expect(t.title.length).toBeLessThanOrEqual(60);
    expect(t.description.length).toBeGreaterThanOrEqual(120);
    expect(t.description.length).toBeLessThanOrEqual(160);
    expect(t.dataDeps.join(" ")).toMatch(/PandaScore/);
    expect(t.sources.some((s) => s.url.startsWith("https://pandascore.co"))).toBe(true);
    expect(t.faq.length).toBeGreaterThanOrEqual(4);
    expect(t.sections.length).toBeGreaterThanOrEqual(3);
  });
});
