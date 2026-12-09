import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCoachContext, dataSources, demoAggregate, demoLines, matchTrend, suggestTools, EMPTY_DATA, type CoachData } from "@/lib/coach-context";
import { analyzeDemo, type RawDemo } from "@/lib/demo/analyze";
import { modelTier, buildPrompt, COACH_LINKS } from "@/lib/coach";
import { getTool } from "@/tools/registry";
import type { MatchLike } from "@/lib/match-review";
import type { LeetifyProfile } from "@/lib/leetify";

const NOW = Date.UTC(2026, 11, 9, 12);
const DAY = 86_400_000;
const m = (daysAgo: number, o: Partial<Omit<MatchLike, "playedAt">> = {}): MatchLike & { playedAt: Date; notes: string } => ({
  map: "mirage", roundsWon: 13, roundsLost: 10, kills: 20, deaths: 16, assists: 4, damage: 2070, kastRounds: 17, headshots: 9, mistakes: [], playedAt: new Date(NOW - daysAgo * DAY), notes: "PRIVATE NOTE 76561198000000001", ...o,
});
const raw = JSON.parse(readFileSync(path.join(__dirname, "../../fixtures/demo/valve-mirage-raw.json"), "utf8")) as RawDemo;
const demo = analyzeDemo(raw, "76561190000000005");
const leetify: LeetifyProfile = {
  name: "LeetifyName", profileUrl: "https://leetify.com/app/profile/76561198000000001", winrate: 0.52, totalMatches: 300, firstMatchDate: null, bans: [],
  ranks: { leetify: 1.2, premier: 15000, faceit: 6, faceitElo: 1400, wingman: null, renown: null, competitive: [] },
  rating: { aim: 61.5, positioning: 48.2, utility: 39.9 },
  stats: { reactionTimeMs: 512, preaim: 9.1, accuracyHead: 0.18, accuracyEnemySpotted: 0.3, sprayAccuracy: 0.35, counterStrafing: 0.7 },
  recentMatches: [{ finishedAt: "2026-12-01T00:00:00Z", source: "matchmaking", outcome: "win", map: "de_nuke", score: [13, 7] }],
};

function data(o: Partial<CoachData> = {}): CoachData {
  return { ...EMPTY_DATA, ...o };
}

describe("coach context builder", () => {
  it("states clearly when there is no data, and never claims demo analysis without demos", () => {
    const c = buildCoachContext(data(), NOW);
    expect(c).toContain("No matches recorded yet.");
    expect(c).toContain("No parsed demos. Do not claim to have analysed any demo or footage.");
    expect(c).toContain("DATA AVAILABLE: none");
    expect(c).toContain("Only aggregate match metadata is available");
  });

  it("aggregates recorded matches overall, by map, last 10 and the trend against the 10 before", () => {
    const newer = Array.from({ length: 10 }, (_, i) => m(i + 1, { kills: 24, deaths: 12, damage: 2300 }));
    const older = Array.from({ length: 10 }, (_, i) => m(i + 20, { kills: 12, deaths: 18, damage: 1610, roundsWon: 8, roundsLost: 13, map: "nuke" }));
    const c = buildCoachContext(data({ matches: [...older, ...newer] }), NOW);
    expect(c).toContain("Matches recorded: 20 (W 10 / L 10 / T 0), win rate 50%.");
    expect(c).toContain("Last 10 matches: 10 matches, win rate 100%, K/D 2, ADR 100");
    expect(c).toMatch(/Trend, last 10 matches vs the 10 before: win rate 0% → 100% \(\+100%\); K\/D 0\.67 → 2 \(\+1\.3\); ADR 76\.7 → 100 \(\+23\.3\)/);
    expect(c).toMatch(/By map: Mirage 10 games, 100% wins.*Nuke 10 games, 0% wins/);
    expect(matchTrend(newer.slice(0, 2), older, 3)).toBeNull();
  });

  it("computes weekly deltas itself (last 7 days vs the 7 before)", () => {
    const c = buildCoachContext(data({
      matches: [m(1, { kills: 30, deaths: 10 }), m(2, { kills: 30, deaths: 10 }), m(9, { kills: 10, deaths: 20, roundsWon: 5, roundsLost: 13 }), m(10, { kills: 10, deaths: 20, roundsWon: 5, roundsLost: 13 })],
      training: [{ kind: "aim", score: 5000, at: new Date(NOW - DAY) }, { kind: "aim", score: 4000, at: new Date(NOW - 8 * DAY) }],
    }), NOW);
    expect(c).toContain("Matches 2 vs 2; training sessions 1 vs 1");
    expect(c).toMatch(/Match stats: win rate 0% → 100% \(\+100%\); K\/D 0\.5 → 3 \(\+2\.5\)/);
    expect(c).toMatch(/Aim trainer: 2 sessions, personal best 5000, improved from 4000; 7-day average 4000 → 5000 \(\+1000\)/);
  });

  it("summarises parsed demos from the uploader's own line only (duels, trades, utility)", () => {
    const lines = demoLines([{ result: demo, createdAt: new Date(NOW - DAY), fileModifiedAt: null }, { result: analyzeDemo(raw, null), createdAt: new Date(NOW), fileModifiedAt: null }]);
    expect(lines).toHaveLength(1); // the analysis without the uploader is skipped
    const g = demoAggregate(lines);
    const me = demo.players.find((p) => p.isYou)!;
    expect(g).toMatchObject({ demos: 1, rounds: 13, kd: Math.round((me.kills / me.deaths) * 100) / 100, kast: me.kast, openingWins: me.openingWins, openingLosses: me.openingLosses, tradeKills: me.tradeKills, deaths: me.deaths });
    const c = buildCoachContext(data({ demos: lines }), NOW);
    expect(c).toContain("Demos analysed: 1 (13 rounds)");
    expect(c).toContain(`Opening duels: ${me.openingWins} won / ${me.openingLosses} lost.`);
    expect(c).toContain("parsed demo events");
    expect(c).not.toContain("Only aggregate match metadata");
  });

  it("never includes names, SteamIDs, notes, file names or calendar dates", () => {
    const lines = demoLines([{ result: demo, createdAt: new Date(NOW - DAY), fileModifiedAt: new Date(NOW - 2 * DAY) }]);
    const c = buildCoachContext(data({ matches: Array.from({ length: 12 }, (_, i) => m(i)), demos: lines, training: [{ kind: "reaction", score: 210, at: new Date(NOW) }], leetify }), NOW);
    for (const p of demo.players) expect(c).not.toContain(p.name);
    expect(c).not.toMatch(/7656119\d{10}/);
    expect(c).not.toContain("PRIVATE NOTE");
    expect(c).not.toContain("LeetifyName");
    expect(c).not.toContain("leetify.com");
    expect(c).not.toMatch(/20\d\d-\d\d-\d\d/);
  });

  it("passes Leetify metrics through with Leetify's names and an attribution label", () => {
    const c = buildCoachContext(data({ leetify }), NOW);
    expect(c).toContain("Data Provided by Leetify");
    expect(c).toContain("Ratings: aim 61.5, positioning 48.2, utility 39.9. Win rate 52% over 300 matches.");
    expect(c).toContain("Reaction time 512 ms");
    expect(dataSources(data({ leetify })).leetify).toBe(true);
  });

  it("suggests only live registry tools, with the reason taken from the data", () => {
    const weak = Array.from({ length: 5 }, (_, i) => m(i, { damage: 1200, kastRounds: 12, mistakes: ["utility_unused", "economy"] }));
    const s = suggestTools(data({ matches: weak }));
    expect(s.length).toBeGreaterThan(0);
    expect(s.length).toBeLessThanOrEqual(6);
    for (const t of s) {
      expect(getTool(t.path.slice(1))?.status).toBe("live");
      expect(COACH_LINKS).toContain(t.path);
    }
    expect(s.find((t) => t.path === "/cs2-aim-trainer")?.why).toMatch(/ADR 52\.2 in recorded matches is below 70/);
    expect(buildCoachContext(data({ matches: weak }), NOW)).toContain("SUGGESTED CS2POLICE TOOLS");
  });
});

describe("coach prompt and model routing", () => {
  it("routes short Q&A to the economical model and reviews or long questions to the larger one", () => {
    expect(modelTier("question", "How do I fix stutter?")).toBe("simple");
    expect(modelTier("question", "x".repeat(401))).toBe("complex");
    expect(modelTier("weekly_review", "")).toBe("complex");
    expect(modelTier("performance_review", "")).toBe("complex");
    expect(modelTier("map_plan", "")).toBe("complex");
  });
  it("keeps the old array form working and caps the data block", () => {
    const p = buildPrompt("question", [m(1)], "What now?");
    expect(p).toContain("Matches recorded: 1");
    const big = buildPrompt("performance_review", data({ matches: Array.from({ length: 60 }, (_, i) => m(i, { mistakes: Object.keys({ crosshair_placement: 1, overpeeking: 1, no_trade: 1, utility_unused: 1, bad_flashes: 1, economy: 1, spray_control: 1, positioning: 1 }) })) }), "");
    expect(big.length).toBeLessThan(9000);
    expect(buildPrompt("map_plan", data({ matches: [m(1)] }), "", { map: "mirage" })).toContain("MAP: Mirage");
  });
});
