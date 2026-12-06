import { describe, expect, it } from "vitest";
import { bandFor, computeTrustScore, NOT_ENOUGH_DATA, TRUST_BANDS, TRUST_BASE, TRUST_DISCLAIMER, TRUST_METHOD, TRUST_NAME, type TrustInput } from "@/lib/trust-score";

const NOW = new Date("2026-12-06T00:00:00Z");
const DAY = 86400;
const created = (daysAgo: number) => Math.floor(NOW.getTime() / 1000) - daysAgo * DAY;
const cleanBans = { vacBanned: false, numberOfVacBans: 0, numberOfGameBans: 0, daysSinceLastBan: 0, communityBanned: false, economyBan: "none" };
/** Only the ban record is known; every optional signal is private. */
const bare: TrustInput = { bans: cleanBans, visibility: null, profileConfigured: null, accountCreated: null, steamLevel: null, cs2Minutes: null, gamesOwned: null, friendCount: null };
const run = (over: Partial<TrustInput>) => computeTrustScore({ ...bare, ...over }, NOW);
const effect = (over: Partial<TrustInput>, key: string) => run(over).factors.find((f) => f.key === key)?.effect;

describe("naming and honesty", () => {
  it("is named as our own score and disclaims Valve's Trust Factor", () => {
    expect(TRUST_NAME).toBe("CS2Police Trust Score");
    expect(TRUST_DISCLAIMER).toBe("Our own estimate from public Steam data. Not Valve's Trust Factor, not proof of cheating or of fair play.");
  });
  it("never uses accusing language in labels, details or the methodology", () => {
    const all = [
      run({ bans: { ...cleanBans, vacBanned: true, numberOfVacBans: 2, numberOfGameBans: 2, daysSinceLastBan: 5, communityBanned: true, economyBan: "banned" }, accountCreated: created(3), steamLevel: 0, cs2Minutes: 60, gamesOwned: 1, friendCount: 0, profileConfigured: false, visibility: 1, matchHistory: { totalMatches: 3, firstMatchDate: null, bans: [{ platform: "faceit", since: null }] } }),
      run({ accountCreated: created(4000), steamLevel: 60, cs2Minutes: 200000, gamesOwned: 300, friendCount: 200, profileConfigured: true, visibility: 3 }),
    ].flatMap((r) => [r.bandLabel, ...r.factors.flatMap((f) => [f.label, f.detail])]).concat(TRUST_METHOD.flatMap((m) => [m.heading, ...m.rows]), TRUST_BANDS.map((b) => b.label)).join(" ").toLowerCase();
    for (const w of ["cheater", "suspicious", "hacker", "smurf", "guilty"]) expect(all).not.toContain(w);
  });
});

describe("bands", () => {
  it("maps scores to bands at the documented boundaries", () => {
    expect(bandFor(100).label).toBe("Established");
    expect(bandFor(75).band).toBe("established");
    expect(bandFor(74).band).toBe("typical");
    expect(bandFor(55).band).toBe("typical");
    expect(bandFor(54).band).toBe("mixed");
    expect(bandFor(35).band).toBe("mixed");
    expect(bandFor(34).band).toBe("high_risk");
    expect(bandFor(0).label).toBe("High risk signals");
  });
  it("an old, active, clean, public account is Established with high confidence", () => {
    const r = run({ accountCreated: created(4000), steamLevel: 25, cs2Minutes: 2000 * 60, gamesOwned: 120, friendCount: 80, profileConfigured: true, visibility: 3 });
    // 50 +10 no bans +15 age +6 level +10 hours +5 games +3 friends +1 setup +2 public = 102 → clamped
    expect(r.score).toBe(100);
    expect(r.band).toBe("established");
    expect(r.confidence).toBe("high");
    expect(r.missing).toEqual([]);
  });
  it("a brand-new empty account with a recent VAC ban lands in High risk signals", () => {
    const r = run({ bans: { ...cleanBans, vacBanned: true, numberOfVacBans: 1, daysSinceLastBan: 10 }, accountCreated: created(20), steamLevel: 0, cs2Minutes: 5 * 60, gamesOwned: 1, friendCount: 0, profileConfigured: false, visibility: 3 });
    // 50 -40 -15 -5 -8 -3 -2 -4 +2 = -25 → 0
    expect(r.score).toBe(0);
    expect(r.band).toBe("high_risk");
  });
});

describe("each factor", () => {
  it("sums base + factors exactly (deterministic)", () => {
    const input = { accountCreated: created(800), steamLevel: 12, cs2Minutes: 300 * 60, gamesOwned: 10, friendCount: 20, profileConfigured: true, visibility: 3 };
    const r = run(input);
    expect(r.score).toBe(TRUST_BASE + r.factors.reduce((n, f) => n + f.effect, 0));
    expect(r.score).toBe(50 + 10 + 4 + 4 + 4 + 2 + 2 + 1 + 2);
    expect(run(input)).toEqual(r);
  });
  it("account age steps", () => {
    expect([10, 100, 300, 800, 1500, 3000, 5000].map((d) => effect({ accountCreated: created(d) }, "age"))).toEqual([-15, -8, -3, 4, 8, 12, 15]);
  });
  it("Steam level steps", () => {
    expect([0, 3, 7, 15, 30, 80].map((v) => effect({ steamLevel: v }, "level"))).toEqual([-5, 0, 2, 4, 6, 8]);
  });
  it("CS2 hours steps", () => {
    expect([5, 30, 100, 300, 1000, 3000].map((h) => effect({ cs2Minutes: h * 60 }, "cs2_hours"))).toEqual([-8, -4, 0, 4, 7, 10]);
  });
  it("games owned and friends steps", () => {
    expect([1, 3, 10, 50, 500].map((v) => effect({ gamesOwned: v }, "games"))).toEqual([-3, 0, 2, 4, 5]);
    expect([0, 5, 20, 100].map((v) => effect({ friendCount: v }, "friends"))).toEqual([-2, 0, 2, 3]);
  });
  it("profile set-up and visibility", () => {
    expect(effect({ profileConfigured: true }, "profile_setup")).toBe(1);
    expect(effect({ profileConfigured: false }, "profile_setup")).toBe(-4);
    expect(effect({ visibility: 3 }, "visibility")).toBe(2);
    expect(effect({ visibility: 1 }, "visibility")).toBe(0); // privacy is not penalised
  });
  it("no bans on record adds 10", () => {
    expect(effect({}, "no_bans")).toBe(10);
  });
  it("VAC and game bans are weighted by recency and cap the score", () => {
    const vac = (days: number, n = 1) => run({ accountCreated: created(4000), bans: { ...cleanBans, vacBanned: true, numberOfVacBans: n, daysSinceLastBan: days } });
    expect([100, 500, 2000, 4000].map((d) => vac(d).factors.find((f) => f.key === "vac")!.effect)).toEqual([-40, -30, -20, -12]);
    expect([100, 500, 2000, 4000].map((d) => vac(d).cap!.max)).toEqual([30, 45, 60, 70]);
    expect(vac(100, 3).factors.find((f) => f.key === "vac")!.effect).toBe(-45);
    const game = (days: number, n = 1) => run({ accountCreated: created(4000), bans: { ...cleanBans, numberOfGameBans: n, daysSinceLastBan: days } });
    expect([100, 500, 2000, 4000].map((d) => game(d).factors.find((f) => f.key === "game_ban")!.effect)).toEqual([-35, -25, -15, -10]);
    expect(game(100, 2).factors.find((f) => f.key === "game_ban")!.effect).toBe(-40);
    expect(vac(100).factors.some((f) => f.key === "no_bans")).toBe(false);
  });
  it("an old ban on a long-standing account still cannot reach Established", () => {
    const r = run({ bans: { ...cleanBans, vacBanned: true, numberOfVacBans: 1, daysSinceLastBan: 4000 }, accountCreated: created(6000), steamLevel: 60, cs2Minutes: 5000 * 60, gamesOwned: 300, friendCount: 100, profileConfigured: true, visibility: 3 });
    expect(r.score).toBe(70);
    expect(r.band).toBe("typical");
    expect(r.cap?.max).toBe(70);
  });
  it("ban details keep Steam's neutral wording (account-wide, game not identified)", () => {
    const f = run({ accountCreated: created(900), bans: { ...cleanBans, vacBanned: true, numberOfVacBans: 1, daysSinceLastBan: 50 } }).factors.find((x) => x.key === "vac")!;
    expect(f.detail).toContain("does not say which game");
  });
  it("community ban and economy status", () => {
    expect(effect({ bans: { ...cleanBans, communityBanned: true } }, "community_ban")).toBe(-15);
    expect(effect({ bans: { ...cleanBans, economyBan: "banned" } }, "economy_ban")).toBe(-15);
    expect(effect({ bans: { ...cleanBans, economyBan: "probation" } }, "economy_ban")).toBe(-8);
    expect(effect({}, "economy_ban")).toBeUndefined();
  });
  it("Leetify: only match count (small, positive) and listed bans are used", () => {
    const mh = (totalMatches: number | null, bans: { platform: string; since: string | null }[] = []) => ({ matchHistory: { totalMatches, firstMatchDate: "2020-01-15T16:43:05.000Z", bans } });
    expect([10, 100, 1278].map((n) => effect(mh(n), "match_history"))).toEqual([0, 2, 4]);
    expect(effect(mh(null), "match_history")).toBeUndefined();
    const banned = run({ accountCreated: created(900), ...mh(300, [{ platform: "faceit", since: "2025-03-01T00:00:00.000Z" }]) });
    const f = banned.factors.find((x) => x.key === "leetify_ban")!;
    expect(f.label).toBe("Ban reported by Leetify");
    expect(f.effect).toBe(-15);
    expect(f.detail).toContain("faceit");
    expect(f.detail).toContain("2025-03-01");
  });
});

describe("private and low-data behaviour", () => {
  it("shows no number when only the ban record is known", () => {
    const r = run({ visibility: 1 });
    expect(r.score).toBeNull();
    expect(r.band).toBeNull();
    expect(r.bandLabel).toBe(NOT_ENOUGH_DATA);
    expect(r.confidence).toBe("low");
    expect(r.missing).toEqual(["Account age", "Steam level", "CS2 playtime", "Games owned", "Friend count"]);
  });
  it("shows no number without a ban record, whatever else is known", () => {
    const r = run({ bans: null, accountCreated: created(4000), steamLevel: 50, cs2Minutes: 60000, gamesOwned: 100, friendCount: 100 });
    expect(r.score).toBeNull();
    expect(r.missing).toContain("Steam ban record");
  });
  it("privacy lowers confidence, not the score", () => {
    const full = { accountCreated: created(2000), steamLevel: 12, cs2Minutes: 100 * 60, gamesOwned: 3, friendCount: 5 };
    expect(run(full).confidence).toBe("high");
    expect(run({ accountCreated: created(2000), steamLevel: 12 }).confidence).toBe("medium");
    const one = run({ accountCreated: created(2000) });
    expect(one.confidence).toBe("low");
    expect(one.score).toBe(50 + 10 + 12);
    // hiding neutral signals changes nothing but the confidence and the missing list
    expect(run({ accountCreated: created(2000), steamLevel: 3 }).score).toBe(one.score);
    expect(one.missing).toEqual(["Steam level", "CS2 playtime", "Games owned", "Friend count"]);
  });
  it("a private profile with a clean record scores the same as the public one minus only the +2 for being public", () => {
    const a = run({ accountCreated: created(2000), visibility: 3 }).score!;
    const b = run({ accountCreated: created(2000), visibility: 1 }).score!;
    expect(a - b).toBe(2);
  });
  it("ignores invalid numbers instead of treating them as zero", () => {
    const r = run({ accountCreated: created(2000), steamLevel: Number.NaN, cs2Minutes: -5, gamesOwned: Number.POSITIVE_INFINITY });
    expect(r.factors.map((f) => f.key)).not.toEqual(expect.arrayContaining(["level", "cs2_hours", "games"]));
    expect(r.missing).toEqual(expect.arrayContaining(["Steam level", "CS2 playtime", "Games owned"]));
  });
});

describe("performance stats never affect the score", () => {
  it("returns an identical result whatever performance numbers are attached", () => {
    const base: TrustInput = { ...bare, accountCreated: created(1200), steamLevel: 9, cs2Minutes: 400 * 60, gamesOwned: 12, friendCount: 14, profileConfigured: true, visibility: 3, matchHistory: { totalMatches: 120, firstMatchDate: null, bans: [] } };
    const plain = computeTrustScore(base, NOW);
    const godlike = { ...base, kills: 999999, deaths: 1, kd: 50, headshotPct: 99, accuracy: 0.98, winrate: 0.99, cs2Stats: { kills: 999999, headshotKills: 999998 }, leetify: { rating: { aim: 100 }, stats: { reactionTimeMs: 90, preaim: 0.1, accuracyHead: 99 }, ranks: { premier: 35000, faceit: 10 } }, matchHistory: { ...base.matchHistory!, winrate: 0.99, aim: 100, reactionTimeMs: 90 } };
    const awful = { ...base, kills: 1, deaths: 99999, kd: 0.01, headshotPct: 0, accuracy: 0.01, winrate: 0.01 };
    expect(computeTrustScore(godlike as TrustInput, NOW)).toEqual(plain);
    expect(computeTrustScore(awful as TrustInput, NOW)).toEqual(plain);
  });
  it("no factor or methodology row scores a performance metric", () => {
    const keys = run({ accountCreated: created(1200), steamLevel: 9, cs2Minutes: 400 * 60, gamesOwned: 12, friendCount: 14, profileConfigured: true, visibility: 3, matchHistory: { totalMatches: 500, firstMatchDate: null, bans: [] } }).factors.map((f) => f.key);
    expect(keys.sort()).toEqual(["age", "cs2_hours", "friends", "games", "level", "match_history", "no_bans", "profile_setup", "visibility"]);
    expect(TRUST_METHOD.find((m) => m.heading === "Never used")!.rows[0]).toMatch(/K\/D.*never change the score/);
  });
});
