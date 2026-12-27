import { isSteamId64 } from "../steam/ids";
import type { DemoResult } from "./analyze";
import { killTime, reviewPlayers } from "./review";

export const TARGET_TTL = 86400000;

// Only retain IDs for high-signal rows. Never resolve a target from a display name.
export function reportTargets(result:DemoResult, slots:Map<number,string>, ownId:string) {
  const reports = reviewPlayers(result);
  const targets:Record<number,string> = {};
  result.players.forEach((p,i) => {
    const id = p.slot === undefined ? null : slots.get(p.slot);
    if (p.slot !== undefined && id && id !== ownId && !p.isYou && isSteamId64(id) && (reports[i]?.percent ?? 0) > 50) targets[p.slot]=id;
  });
  return targets;
}

export function prepareDemoReport(result:DemoResult, slot:number, targets:Record<number,string>) {
  const i = result.players.findIndex(p => p.slot === slot);
  const id = targets[slot];
  if (i < 0 || !id || !isSteamId64(id) || result.players[i].isYou) return null;
  const review = reviewPlayers(result)[i];
  if (!review || (review.percent ?? 0) <= 50) return null;
  const walls = review.events.some(k => k.wallbang || k.throughSmoke);
  const aim = review.events.some(k => k.headshot && (k.turn4 ?? 0)>=35);
  const reason = walls && !aim ? "wall_hacking" : aim && !walls ? "aim_hacking" : "other_hacking";
  const lines = review.events.slice(0,6).map(k => {
    const facts = [k.wallbang && "penetration", k.throughSmoke && "smoke", k.attackerBlind && "flashed",
      k.headshot && "headshot", k.turn4 !== undefined && k.turn4 >= 35 && k.turn4+"° turn over four ticks",
      k.trade && "trade", k.assister && "assisted", k.context?.teammateHitMs != null && "prior teammate hit",
      (k.context?.victimShotMs != null || k.context?.victimSoundMs != null) && "possible sound cue"];
    return "Round "+k.round+" · "+killTime(k)+" · tick "+k.tick+" · "+k.weapon.replace(/[^a-zA-Z0-9_-]/g,"")+" · "+facts.filter(Boolean).join(", ");
  });
  const notes = ["Please review these CS2 replay events on "+result.map.replace(/[^a-zA-Z0-9_-]/g,"")+".",
    ...lines, "Timing and shot flags alone cannot establish cheating."].join("\n");
  return {id,reason,notes};
}
