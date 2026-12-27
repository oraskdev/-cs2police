import { describe, expect, it } from "vitest";
import { prepareDemoReport, reportTargets } from "@/lib/demo/report";
import { reviewPlayers } from "@/lib/demo/review";
import type { DemoResult } from "@/lib/demo/analyze";

function match(count = 6) {
  const players = Array.from({length: count}, (_,i) => ({name: String(i), team: i < 3 ? "A" : "B", roundsPlayed: 15, kills: 10}));
  return { players, kills: players.flatMap(p => Array.from({length:10}, (_,i) => ({
    attacker: p.name, attackerTeam: p.team, victimTeam: p.team === "A" ? "B" : "A", weapon: "ak47",
    round: i+1, headshot: true, throughSmoke: p.name === "0" && i < 5,
  }))) } as unknown as DemoResult;
}
describe("private demo review", () => {
  it("provides replay evidence for repeated outliers, never just high headshot rates", () => {
    const reports = reviewPlayers(match());
    expect(reports[0]?.flagged).toBe(true);
    expect(reports[0]?.events.map(e => e.round)).toEqual([1,2,3,4,5]);
    expect(reports.slice(1).every(r => r && !r.flagged)).toBe(true);
  });
  it("abstains for ambiguous names, missing kills or small peer groups", () => {
    const m = match(8);
    m.players[1].name = "0";
    m.players[2].kills++;
    expect(reviewPlayers(m)[0]).toBeNull();
    expect(reviewPlayers(m)[2]).toBeNull();
    expect(reviewPlayers(match(5))[0]).toMatchObject({ baseline:null, flagged:false, percent:50 });
  });
  it("counts overlapping signals just once and distinguishes absent aim samples", () => {
    const m=match();
    m.kills[0].turn4=45;
    m.kills[0].wallbang=true;
    m.kills[5].turn4=40;
    expect(reviewPlayers(m)[0]).toMatchObject({percent:60,aimSamples:2});
    expect(reviewPlayers(m)[1]).toMatchObject({percent:0,aimSamples:0});
  });
  it("distinguishes supporting information from an unexplained outlier", () => {
    const m = match();
    m.kills.forEach(k => { k.trade = true; });
    expect(reviewPlayers(m)[0]).toMatchObject({percent:50,supported:5,flagged:false});
  });
  it("binds only over-50% reviews to the exact non-self slot and builds evidence without an accusation", () => {
    const m=match();
    const id="76561198000100001";
    const slots=new Map([[7,id]]);
    m.map="de_nuke";
    m.players[0].slot=7;
    m.kills.filter(k=>k.attacker==="0").forEach(k=>{ k.attackerSlot=7; k.sec=5; k.tick=1320; });
    expect(reportTargets(m,slots,"other")).toEqual({});
    m.kills[5].wallbang=true;
    expect(reportTargets(m,slots,id)).toEqual({});
    expect(reportTargets(m,new Map([[7,"bot:alias"]]),"other")).toEqual({});
    const targets=reportTargets(m,slots,"other");
    const draft=prepareDemoReport(m,7,targets);
    expect(draft).toMatchObject({id,reason:"wall_hacking"});
    expect(draft?.notes).toContain("Round 6 · 0:05.0 into round · tick 1320");
    expect(prepareDemoReport(m,8,targets)).toBeNull();
    m.players[0].isYou=true;
    expect(prepareDemoReport(m,7,targets)).toBeNull();
  });
  it("ignores a single round and common patterns", () => {
    const m = match();
    m.kills.forEach(k => { k.round = 1; });
    expect(reviewPlayers(m)[0]?.flagged).toBe(false);
    const shared = match();
    shared.kills.forEach(k => { k.throughSmoke = k.round <= 5; });
    expect(reviewPlayers(shared).every(r => r && !r.flagged)).toBe(true);
  });
});
