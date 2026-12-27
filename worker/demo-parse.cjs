/* eslint-disable */
"use strict";
/**
 * Isolated CS2 demo parser process. Started by src/lib/demo/runner.ts with a hard timeout and a memory guard;
 * never imported by the web server, so a crash or runaway parse can only take down this child.
 *
 * Usage: node worker/demo-parse.cjs <path-to-.dem>
 * Output: one JSON document on stdout (the RawDemo shape in src/lib/demo/raw.ts). Errors: exit code 2 and a
 * one-line message on stderr. The file is only read; the caller deletes it.
 *
 * Parser: @laihoe/demoparser2 (MIT, https://github.com/LaihoE/demoparser). It memory-maps the file, so most of
 * the resident memory is reclaimable page cache; the caller guards the anonymous (heap) memory.
 */
const parser = require("@laihoe/demoparser2");

const file = process.argv[2];
if (!file) { process.stderr.write("missing file argument\n"); process.exit(2); }

/** Events we read and, for each, the only fields we keep (everything else the parser returns is dropped). */
const EVENTS = {
  begin_new_match: [],
  round_start: [],
  round_freeze_end: [],
  round_end: ["winner", "reason"],
  round_officially_ended: [],
  player_death: ["attacker_name", "attacker_steamid", "attacker_team_num", "user_name", "user_steamid", "user_team_num", "assister_name", "assister_steamid", "assister_team_num", "assistedflash", "weapon", "headshot", "penetrated", "thrusmoke", "noscope", "attackerblind"],
  weapon_fire: ["user_steamid", "weapon"],
  player_sound: ["user_steamid"],
  player_footstep: ["user_steamid"],
  player_hurt: ["attacker_steamid", "attacker_team_num", "user_steamid", "user_team_num", "dmg_health", "health", "weapon"],
  player_blind: ["attacker_steamid", "attacker_team_num", "user_steamid", "user_team_num", "blind_duration"],
  bomb_planted: ["user_name", "user_steamid", "site"],
  bomb_defused: ["user_name", "user_steamid", "site"],
  bomb_exploded: ["site"],
  flashbang_detonate: ["user_steamid"],
  hegrenade_detonate: ["user_steamid"],
  smokegrenade_detonate: ["user_steamid"],
  inferno_startburn: ["user_steamid"],
  cs_win_panel_match: [],
};
const COMMON = ["tick", "total_rounds_played", "is_warmup_period"];

function pick(e, keys) {
  const o = {};
  for (const k of COMMON) if (e[k] !== undefined && e[k] !== null) o[k] = e[k];
  for (const k of keys) if (e[k] !== undefined && e[k] !== null) o[k] = e[k];
  return o;
}

try {
  // The native parser aborts the whole process on some malformed input, which is why it runs in this child.
  // Check the Source 2 file stamp first so obviously wrong files fail with a clear message instead.
  const fd = require("fs").openSync(file, "r");
  const stamp = Buffer.alloc(8);
  require("fs").readSync(fd, stamp, 0, 8, 0);
  require("fs").closeSync(fd);
  if (stamp.toString("latin1") !== "PBDEMS2\0") throw new Error("not a CS2 (Source 2) demo");
  const header = parser.parseHeader(file) || {};
  if (!String(header.demo_file_stamp || "").startsWith("PBDEMS2")) throw new Error("not a CS2 (Source 2) demo");
  // Not filtered by listGameEvents(): the parser synthesises round_start/round_end even when the demo's own event
  // list does not declare them.
  const all = parser.parseEvents(file, Object.keys(EVENTS), ["team_num"], ["total_rounds_played", "is_warmup_period"]) || [];
  const events = {};
  for (const n of Object.keys(EVENTS)) events[n] = [];
  for (const e of all) if (events[e.event_name]) events[e.event_name].push(pick(e, EVENTS[e.event_name]));

  const players = (parser.parsePlayerInfo(file) || []).map((p) => ({ name: String(p.name ?? ""), steamid: String(p.steamid ?? ""), team_number: Number(p.team_number ?? 0) }));

  // Each player's side and team score at every round boundary we know of. This gives the round winner even when a
  // demo has no round_end events (some FACEIT demos), and handles half-time and overtime side swaps.
  const boundary = ["round_end", "round_officially_ended", "cs_win_panel_match", "round_freeze_end", "begin_new_match"];
  const ticks = [...new Set(boundary.flatMap((n) => events[n].filter((e) => !e.is_warmup_period).map((e) => e.tick)))].sort((a, b) => a - b);
  // Sample the view at the death tick and four ticks before. Reuse the boundary
  // pass and discard raw view angles, names and IDs from the extra samples.
  const deaths = events.player_death.filter(e => !e.is_warmup_period && e.tick >= 4 && e.attacker_steamid).slice(0, 600);
  // Anchor the aim samples to a same-weapon fire event, not a speculative
  // visibility time. Only keep horizontal offsets, never the position stream.
  const shots = new Set(events.weapon_fire.map(e =>
    e.user_steamid + "/" + String(e.weapon).replace(/^weapon_/,"") + "/" + e.tick));
  const offsets = [32,28,24,20,16,12,8,4,0];
  const wanted = [...new Set([...ticks, ...deaths.flatMap(e => {
    const prefix = e.attacker_steamid + "/" + String(e.weapon).replace(/^weapon_/,"") + "/";
    const fire = [e.tick,e.tick-1,e.tick-2].find(t => shots.has(prefix+t));
    if (fire !== undefined) e.fireTick = fire;
    return [e.tick-4,e.tick,...(fire === undefined ? [] : offsets.map(n => fire-n).filter(n=>n>=0))];
  })])].sort((a,b)=>a-b);
  const boundaries = new Set(ticks);
  let rows = [];
  try {
    if (wanted.length) rows = parser.parseTicks(file, ["team_num","team_rounds_total","yaw","pitch","X","Y"], wanted) || [];
  } catch {
    if (ticks.length) rows = parser.parseTicks(file, ["team_num","team_rounds_total"], ticks) || [];
  }
  const roundTeams = rows.filter(r => boundaries.has(r.tick)).map(r => ({
    tick:r.tick, steamid:String(r.steamid ?? ""), name:String(r.name ?? ""), team_num:Number(r.team_num ?? 0), score:Number(r.team_rounds_total ?? 0)
  }));
  const views = new Map(rows.filter(r => Number.isFinite(r.pitch) && Number.isFinite(r.yaw)).map(r => [r.steamid + "/" + r.tick, r]));
  for (const e of deaths) {
    const before = views.get(e.attacker_steamid + "/" + (e.tick-4));
    const after = views.get(e.attacker_steamid + "/" + e.tick);
    const rad = Math.PI/180;
    if (e.fireTick !== undefined && e.user_steamid) {
      e.bearings = offsets.map(n => {
        const a = views.get(e.attacker_steamid + "/" + (e.fireTick-n));
        const b = views.get(e.user_steamid + "/" + (e.fireTick-n));
        if (!a || !b || ![a.X,a.Y,b.X,b.Y].every(Number.isFinite) || (b.X===a.X && b.Y===a.Y)) return null;
        const delta = Math.atan2(b.Y-a.Y,b.X-a.X)/rad - a.yaw;
        return Math.round(10*Math.abs(((delta+540)%360)-180))/10;
      });
    }
    if (!before || !after) continue;
    const dot = Math.cos(before.pitch*rad)*Math.cos(after.pitch*rad)*Math.cos((before.yaw-after.yaw)*rad)
      + Math.sin(before.pitch*rad)*Math.sin(after.pitch*rad);
    e.turn4 = Math.round(Math.acos(Math.min(1,Math.max(-1,dot)))/rad*10)/10;
  }

  const out = {
    v: 1,
    parser: "demoparser2",
    header: { map_name: String(header.map_name || ""), patch_version: String(header.patch_version || ""), demo_version_name: String(header.demo_version_name || "") },
    tickRate: 64,
    players,
    events,
    roundTeams,
  };
  process.stdout.write(JSON.stringify(out));
} catch (e) {
  process.stderr.write(String((e && e.message) || e).replace(/\s+/g, " ").slice(0, 300) + "\n");
  process.exit(2);
}
