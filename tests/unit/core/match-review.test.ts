import { describe, expect, it } from "vitest";
import { MATCH_INPUT, aggregate, byMap, coachSummary, insights, matchStats, type MatchLike } from "@/lib/match-review";

const m = (o: Partial<MatchLike> = {}): MatchLike => ({ map: "mirage", roundsWon: 13, roundsLost: 10, kills: 20, deaths: 16, assists: 4, damage: 2070, kastRounds: 17, headshots: 9, mistakes: [], playedAt: "2026-12-01", ...o });

describe("match review statistics", () => {
  it("computes per-match K/D, ADR, KAST, HS% and result from the inputs only", () => {
    const s = matchStats(m());
    expect(s).toMatchObject({ rounds: 23, kd: 1.25, kdDiff: 4, adr: 90, kast: 73.9, hsPct: 45, result: "win" });
  });
  it("never invents missing figures and does not divide by zero", () => {
    const s = matchStats(m({ deaths: 0, damage: null, kastRounds: null, headshots: null, kills: 0 }));
    expect(s.kd).toBeNull(); expect(s.adr).toBeNull(); expect(s.kast).toBeNull(); expect(s.hsPct).toBeNull();
  });
  it("aggregates round-weighted ADR/KAST over only the matches that have them, and says how many", () => {
    const a = aggregate([m(), m({ damage: null, kastRounds: null, roundsWon: 5, roundsLost: 13 })]);
    expect(a.matches).toBe(2); expect(a.wins).toBe(1); expect(a.losses).toBe(1); expect(a.winRate).toBe(50);
    expect(a.adr).toBe(90); expect(a.adrMatches).toBe(1); expect(a.kastMatches).toBe(1);
    expect(a.kd).toBe(1.25);
  });
  it("groups by map, most-played first", () => {
    const g = byMap([m(), m({ map: "nuke" }), m({ map: "nuke" })]);
    expect(g.map((x) => x.map)).toEqual(["nuke", "mirage"]);
  });
  it("rejects impossible input", () => {
    const base = { playedAt: "2026-12-01T12:00:00Z", map: "mirage", roundsWon: 13, roundsLost: 10, kills: 20, deaths: 16 };
    expect(MATCH_INPUT.safeParse(base).success).toBe(true);
    expect(MATCH_INPUT.safeParse({ ...base, roundsWon: 0, roundsLost: 0 }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, kastRounds: 40 }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, headshots: 21 }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, damage: 23 * 600 }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, map: "de_fake" }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, mistakes: ["wallhack"] }).success).toBe(false);
    expect(MATCH_INPUT.safeParse({ ...base, playedAt: "2099-01-01" }).success).toBe(false);
  });
});

describe("insights", () => {
  it("needs at least 3 matches", () => {
    expect(insights([m({ mistakes: ["economy"] }), m({ mistakes: ["economy"] })])).toEqual([]);
  });
  it("surfaces recurring self-tagged issues with evidence and practice links to real pages", () => {
    const list = insights([m({ mistakes: ["economy", "tilt"] }), m({ mistakes: ["economy"] }), m({ mistakes: [] }), m({ mistakes: ["economy"] })]);
    const eco = list.find((i) => i.key === "economy")!;
    expect(eco.evidence).toBe("Tagged in 3 of 4 matches.");
    expect(eco.practice.map((p) => p.href)).toContain("/cs2-economy-calculator");
    expect(list.find((i) => i.key === "tilt")).toBeUndefined();
  });
  it("flags low ADR, low KAST and a weak map from numbers", () => {
    const low = (map: string, won: number) => m({ map, roundsWon: won, roundsLost: 13, damage: 1000, kastRounds: 10 });
    const list = insights([low("nuke", 4), low("nuke", 5), low("nuke", 6), m(), m(), m(), m()]);
    expect(list.some((i) => i.key === "weak_map:nuke")).toBe(true);
    const lowAll = insights([low("ancient", 13), low("ancient", 13), low("ancient", 13)]);
    expect(lowAll.some((i) => i.key === "low_adr")).toBe(true);
    expect(lowAll.some((i) => i.key === "low_kast")).toBe(true);
  });
});

describe("coach summary", () => {
  it("contains aggregates only: no notes, dates or identifiers", () => {
    const s = coachSummary([{ ...m(), playedAt: "2026-12-01T21:30:00Z", mistakes: ["economy"] }, m(), m()]);
    expect(s).toContain("Matches recorded: 3");
    expect(s).toContain("mirage 3 games");
    expect(s).not.toMatch(/2026|7656119/);
  });
});
