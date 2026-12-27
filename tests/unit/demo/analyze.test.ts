import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADR, analyzeDemo, mapSlug, ownMatchLine, reasonLabel, type RawDemo, type RawEvent } from "@/lib/demo/analyze";

/**
 * Fixture: the parser output (worker/demo-parse.cjs) for the public awpy-fixtures demo "valve-de_mirage-472514809"
 * (Valve matchmaking, 13-0), anonymised by scripts/make-demo-fixture.ts. The reference values below are the
 * published scoreboard figures for that match (csstats.gg via awpy-fixtures' manifest), mapped to the aliases:
 * Player 9 = 27 kills, 1 death (a suicide), 2 assists, ADR 183.2, HS 41%; Player 5 = 4 kills, 13 deaths, 0 assists,
 * HS 25%, KAST 23.1%.
 */
const raw = JSON.parse(readFileSync(path.join(__dirname, "../../fixtures/demo/valve-mirage-raw.json"), "utf8")) as RawDemo;

describe("demo analysis on a real CS2 demo (anonymised parser output)", () => {
  const r = analyzeDemo(raw, "76561190000000005");
  const p = (n: string) => r.players.find((x) => x.name === n)!;

  it("reads the match header, rounds and final score from the uploader's side", () => {
    expect(r.map).toBe("de_mirage");
    expect(r.mapSlug).toBe("mirage");
    expect(r.rounds).toBe(13);
    expect(r.teams.map((t) => t.score).sort()).toEqual([0, 13]);
    expect(r.you).toEqual({ name: "Player 5", team: "A" });
    expect(r.score).toEqual({ you: 0, opponents: 13 });
    expect(r.players).toHaveLength(10);
  });

  it("matches the published scoreboard for kills, deaths, assists, ADR, HS% and KAST", () => {
    expect(p("Player 9")).toMatchObject({ kills: 27, deaths: 1, assists: 2, adr: 183.2 });
    expect(Math.round(p("Player 9").hsPct!)).toBe(41);
    expect(p("Player 5")).toMatchObject({ kills: 4, deaths: 13, assists: 0, hsPct: 25, kast: 23.1 });
  });

  it("builds a round timeline with winners, sides, reasons, bomb plants and opening kills", () => {
    expect(r.timeline).toHaveLength(13);
    expect(r.timeline[0]).toMatchObject({ n: 1, winner: "B", winnerSide: "T", reason: "Terrorists eliminated the CTs", sides: { A: "CT", B: "T" } });
    expect(r.timeline[0].bombPlanted?.by).toMatch(/^Player \d+$/);
    expect(r.timeline[12]).toMatchObject({ n: 13, winner: "B", winnerSide: "CT", sides: { A: "T", B: "CT" } }); // after the half-time swap
    for (const t of r.timeline) expect(t.opening).not.toBeNull();
    // Every round has exactly one opening kill, so openings won and lost balance out.
    const won = r.players.reduce((s, x) => s + x.openingWins, 0), lost = r.players.reduce((s, x) => s + x.openingLosses, 0);
    expect(won).toBe(13); expect(lost).toBe(13);
  });

  it("lists kills with round, weapon and flags, and marks the uploader only through isYou", () => {
    expect(r.kills.length).toBe(r.players.reduce((s, x) => s + x.deaths, 0));
    expect(r.kills.filter((k) => k.opening)).toHaveLength(13);
    expect(r.players.filter((x) => x.isYou).map((x) => x.name)).toEqual(["Player 5"]);
    // Only derived data: no SteamID anywhere in the stored result.
    expect(JSON.stringify(r)).not.toMatch(/7656119\d{10}/);
  });

  it("produces an After Match Review line for the uploader", () => {
    expect(ownMatchLine(r)).toEqual({ map: "mirage", roundsWon: 0, roundsLost: 13, kills: 4, deaths: 13, assists: 0, damage: p("Player 5").damage, kastRounds: 3, headshots: 1 });
    expect(ownMatchLine(analyzeDemo(raw, "76561199999999999"))).toBeNull();
    expect(analyzeDemo(raw, "76561199999999999").notes.join(" ")).toMatch(/not in this demo/);
  });
});

// ——— synthetic events for exact maths ———

const T = 64; // ticks per second
const A1 = "76561190000000101", A2 = "76561190000000102", B1 = "76561190000000201", B2 = "76561190000000202";
const NAMES: Record<string, string> = { [A1]: "a1", [A2]: "a2", [B1]: "b1", [B2]: "b2" };
const SIDE: Record<string, number> = { [A1]: 3, [A2]: 3, [B1]: 2, [B2]: 2 };
const kill = (tick: number, att: string | null, vic: string, extra: RawEvent = {}): RawEvent => ({ tick, attacker_steamid: att ?? undefined, attacker_name: att ? NAMES[att] : undefined, attacker_team_num: att ? SIDE[att] : undefined, user_steamid: vic, user_name: NAMES[vic], user_team_num: SIDE[vic], weapon: "ak47", headshot: false, ...extra });
const hurt = (tick: number, att: string, vic: string, dmg: number, left: number, weapon = "ak47"): RawEvent => ({ tick, attacker_steamid: att, attacker_team_num: SIDE[att], user_steamid: vic, user_team_num: SIDE[vic], dmg_health: dmg, health: left, weapon });
const snap = (tick: number, scoreA: number, scoreB: number) => Object.keys(NAMES).map((s) => ({ tick, steamid: s, name: NAMES[s], team_num: SIDE[s], score: SIDE[s] === 3 ? scoreA : scoreB }));

function demo(events: Record<string, RawEvent[]>, rounds = 1): RawDemo {
  const starts = Array.from({ length: rounds }, (_, i) => 1000 + i * 10_000);
  const roundTeams = starts.flatMap((s, i) => [...snap(s, i, 0), ...snap(s + 9000, i + 1, 0)]);
  return {
    v: 1, header: { map_name: "de_nuke" }, tickRate: T, players: Object.keys(NAMES).map((s) => ({ name: NAMES[s], steamid: s, team_number: SIDE[s] })),
    events: { begin_new_match: [{ tick: 500 }], round_freeze_end: starts.map((tick) => ({ tick })), round_end: starts.map((s) => ({ tick: s + 9000, winner: "CT", reason: "t_killed" })), ...events },
    roundTeams,
  };
}

describe("demo statistics maths", () => {
  it("anchors teammate, sound and pre-aim evidence before the shot and inside the round", () => {
    const r = analyzeDemo(demo({
      player_death:[kill(2001,A1,B1,{penetrated:1,fireTick:2000,bearings:[20,16,12,9,3,2,1,0,5]})],
      weapon_fire:[{tick:1904,user_steamid:B1,weapon:"ak47"},{tick:1990,user_steamid:A1,weapon:"ak47"},{tick:2000,user_steamid:A1,weapon:"ak47"}],
      player_sound:[{tick:1968,user_steamid:B1},{tick:2001,user_steamid:B1}],
      player_hurt:[hurt(1936,A2,B1,10,90),hurt(1992,A1,B1,15,75),hurt(2001,A1,B1,75,0)],
    }),null);
    expect(r.kills[0]).toMatchObject({round:1,sec:15.6,context:{teammateHitMs:1000,ownHitMs:125,
      victimShotMs:1500,victimSoundMs:500,preAimDegrees:3,alignmentMs:250,fireLagMs:16,burstShots:1,penetrationCount:1}});
    expect(JSON.stringify(r)).not.toContain(A1);
  });
  it("never invents reaction times or carries a teammate hit across rounds", () => {
    const r=analyzeDemo(demo({player_death:[kill(11004,A1,B1)],player_hurt:[hurt(10999,A2,B1,20,80)]},2),null);
    expect(r.kills[0].context).toMatchObject({teammateHitMs:null,preAimDegrees:null,alignmentMs:null,fireLagMs:null});
  });
  it("caps damage at the victim's remaining health and ignores team and self damage (ADR)", () => {
    const r = analyzeDemo(demo({ player_hurt: [hurt(1100, A1, B1, 90, 10), hurt(1200, A1, B1, 120, 0), hurt(1300, A2, A1, 30, 70), hurt(1400, B2, B2, 40, 60)] }), null);
    const a1 = r.players.find((x) => x.name === "a1")!;
    expect(a1.damage).toBe(100); // 90 + min(120, 10)
    expect(a1.adr).toBe(100);
    expect(r.players.find((x) => x.name === "a2")!.damage).toBe(0); // team damage
    expect(ADR(2070, 23)).toBe(90);
    expect(ADR(5, 0)).toBeNull();
  });

  it("detects trades within 5 seconds and credits KAST for traded deaths", () => {
    const r = analyzeDemo(demo({ player_death: [
      kill(2000, B1, A1), // b1 opens on a1
      kill(2000 + 4 * T, A2, B1), // a2 trades within 4 s: a1's death is traded
      kill(2000 + 20 * T, B2, A2), // a2 dies 16 s later: not traded (b2 survives)
    ] }), null);
    const by = (n: string) => r.players.find((x) => x.name === n)!;
    expect(by("a2").tradeKills).toBe(1);
    expect(by("a1").tradedDeaths).toBe(1);
    expect(by("a2").tradedDeaths).toBe(0);
    expect(r.kills.map((k) => [k.opening, k.trade, k.tradedDeath])).toEqual([[true, false, true], [false, true, false], [false, false, false]]);
    // KAST: a1 traded, a2 kill, b1 kill, b2 kill + survived → everyone 100% in this one round.
    expect([by("a1").kast, by("a2").kast, by("b1").kast, by("b2").kast]).toEqual([100, 100, 100, 100]);
    expect(by("b1").openingWins).toBe(1); expect(by("a1").openingLosses).toBe(1);
  });

  it("does not count a kill after the trade window as a trade, and KAST is 0 for an untraded death without K/A", () => {
    const r = analyzeDemo(demo({ player_death: [kill(2000, B1, A1), kill(2000 + 6 * T, A2, B1)] }), null);
    const a1 = r.players.find((x) => x.name === "a1")!;
    expect(a1.tradedDeaths).toBe(0);
    expect(a1.kast).toBe(0);
  });

  it("counts team kills and suicides as deaths but not as kills, and never as opening duels", () => {
    const r = analyzeDemo(demo({ player_death: [kill(1500, A2, A1), kill(1600, null, B2, { weapon: "world" }), kill(1700, B1, A2)] }), null);
    const by = (n: string) => r.players.find((x) => x.name === n)!;
    expect(by("a2")).toMatchObject({ kills: 0, teamKills: 1 });
    expect(by("a1").deaths).toBe(1); expect(by("b2").deaths).toBe(1);
    expect(by("b1")).toMatchObject({ kills: 1, openingWins: 1 });
    expect(r.timeline[0].opening).toEqual({ killer: "b1", victim: "a2", killerTeam: "B" });
  });

  it("counts kill assists and flash assists separately, plus utility thrown and enemies flashed", () => {
    const r = analyzeDemo(demo({
      player_death: [kill(1500, A1, B1, { assister_steamid: A2, assister_name: "a2", assister_team_num: 3, assistedflash: true }), kill(1600, A1, B2, { assister_steamid: A2, assister_name: "a2", assister_team_num: 3, assistedflash: false, headshot: true })],
      flashbang_detonate: [{ tick: 1400, user_steamid: A2 }], smokegrenade_detonate: [{ tick: 1400, user_steamid: A2 }], inferno_startburn: [{ tick: 1450, user_steamid: B1 }],
      player_blind: [{ tick: 1401, attacker_steamid: A2, attacker_team_num: 3, user_steamid: B1, user_team_num: 2, blind_duration: 2.1 }, { tick: 1401, attacker_steamid: A2, attacker_team_num: 3, user_steamid: A1, user_team_num: 3, blind_duration: 0.8 }],
    }), null);
    const a2 = r.players.find((x) => x.name === "a2")!, a1 = r.players.find((x) => x.name === "a1")!;
    expect(a2).toMatchObject({ assists: 1, flashAssists: 1, enemiesFlashed: 1, teammatesFlashed: 1, utility: { flash: 1, he: 0, smoke: 1, molotov: 0 } });
    expect(a1).toMatchObject({ kills: 2, headshots: 1, hsPct: 50, multiKills: { k2: 1, k3: 0, k4: 0, k5: 0 } });
  });

  it("drops warm-up events and everything before the last match restart", () => {
    const d = demo({ player_death: [kill(100, A1, B1), kill(1500, A1, B2, { is_warmup_period: true }), kill(1600, A1, B1)] });
    const r = analyzeDemo(d, null);
    expect(r.players.find((x) => x.name === "a1")!.kills).toBe(1);
  });

  it("uses team scores for winners when the demo has no round_end events", () => {
    const d = demo({}, 2);
    d.events.round_end = [];
    const r = analyzeDemo(d, A1);
    expect(r.timeline.map((t) => t.winner)).toEqual(["A", "A"]);
    expect(r.timeline[0].reason).toBeNull();
    expect(r.score).toEqual({ you: 2, opponents: 0 });
    expect(r.notes.join(" ")).toMatch(/no round-end events/);
  });

  it("treats parser output defensively (bad types, control characters in names)", () => {
    const d = demo({ player_death: [{ tick: "1500", attacker_steamid: A1, attacker_name: "a1", attacker_team_num: "3", user_steamid: B1, user_name: "b1\u0000\u001b[31m", user_team_num: 2, weapon: { x: 1 } } as RawEvent] });
    const r = analyzeDemo(d, null);
    expect(r.kills[0].weapon).toBe("unknown");
    expect(r.kills[0].victim).not.toMatch(/[\u0000-\u001f]/);
  });

  it("maps map names and round-end reasons", () => {
    expect(mapSlug("de_dust2")).toBe("dust2");
    expect(mapSlug("cs_office")).toBe("office");
    expect(mapSlug("de_thera")).toBe("other");
    expect(reasonLabel("bomb_defused")).toBe("Bomb defused");
    expect(reasonLabel(9)).toBe("CTs eliminated the Terrorists");
    expect(reasonLabel("<script>")).toBeNull();
  });
});
