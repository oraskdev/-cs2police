/**
 * CS2 competitive timings. Only values that could be traced to the game's shipped config,
 * the default convar dump or Valve's release notes are listed. Smoke duration, flashbang, HE and decoy
 * fuse/effect times are intentionally absent: no primary source publishes them.
 */
export const TIMERS_VERIFIED_ON = "2026-12-06";

export const TIMER_SOURCES = {
  cfg: { label: "gamemode_competitive.cfg shipped with CS2 (SteamDatabase/GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/cfg/gamemode_competitive.cfg" },
  convars: { label: "CS2 convar dump with default values (cs2.poggu.me)", url: "https://cs2.poggu.me/dumped-data/convar-list/" },
  notes: { label: "Counter-Strike 2 release notes (Valve)", url: "https://www.counter-strike.net/news/updates" },
  wiki: { label: "Defuse Kit — Counter-Strike Wiki (community reference)", url: "https://counterstrike.fandom.com/wiki/Defuse_Kit" },
} as const;

export type SourceKey = keyof typeof TIMER_SOURCES;

export const TIMES = {
  /** mp_freezetime 15 */
  freezeTime: 15,
  /** mp_buytime 20: seconds after the freeze ends during which the buy menu still works. */
  buyTime: 20,
  /** mp_roundtime_defuse 1.92 minutes = 115.2 s, shown on the clock as 1:55. */
  roundTime: 115.2,
  /** mp_c4timer default 40 (not overridden by the competitive config). */
  bombTimer: 40,
  defuseNoKit: 10,
  defuseKit: 5,
  /** inferno_flame_lifetime 7.0 */
  molotovFlame: 7,
  /** inferno_flame_lifetime_incendiary 5.5 */
  incendiaryFlame: 5.5,
  /** molotov_throw_detonate_time 2.0 */
  fireAirBurst: 2,
  /** mp_taser_recharge_time 30; release notes 7 Feb 2024. */
  zeusRecharge: 30,
  /** mp_technical_timeout_duration_s 120 */
  technicalTimeout: 120,
  /** mp_halftime_duration default 15 */
  halftime: 15,
  /** mp_round_restart_delay default 7 */
  roundRestartDelay: 7,
} as const;

export type TimingRow = { group: "Round" | "Bomb" | "Utility" | "Match"; name: string; seconds: number; display: string; detail: string; source: SourceKey };

export const TIMINGS: TimingRow[] = [
  { group: "Round", name: "Freeze time", seconds: TIMES.freezeTime, display: "15 s", detail: "Players are frozen at spawn and can buy. Convar mp_freezetime 15.", source: "cfg" },
  { group: "Round", name: "Buy time after the freeze", seconds: TIMES.buyTime, display: "20 s", detail: "The buy menu stays usable for 20 seconds after the freeze ends (while in a buy zone), so 35 seconds in total. Convar mp_buytime 20.", source: "cfg" },
  { group: "Round", name: "Round time", seconds: TIMES.roundTime, display: "1:55", detail: "mp_roundtime_defuse 1.92 minutes, which is 115.2 seconds and appears as 1:55 on the clock.", source: "cfg" },
  { group: "Round", name: "Delay before the next round", seconds: TIMES.roundRestartDelay, display: "7 s", detail: "Default mp_round_restart_delay 7; the competitive config does not override it.", source: "convars" },
  { group: "Bomb", name: "C4 timer", seconds: TIMES.bombTimer, display: "40 s", detail: "From the moment the bomb is armed until it explodes. Default mp_c4timer 40; the competitive config does not override it.", source: "convars" },
  { group: "Bomb", name: "Defuse without a kit", seconds: TIMES.defuseNoKit, display: "10 s", detail: "Hold the use key for ten uninterrupted seconds.", source: "wiki" },
  { group: "Bomb", name: "Defuse with a kit", seconds: TIMES.defuseKit, display: "5 s", detail: "A defuse kit ($400, CT only) halves the defuse time.", source: "wiki" },
  { group: "Utility", name: "Molotov flame lifetime", seconds: TIMES.molotovFlame, display: "7 s", detail: "Convar inferno_flame_lifetime 7.0: the average lifetime of each flame. Fire is extinguished early by a smoke grenade.", source: "convars" },
  { group: "Utility", name: "Incendiary flame lifetime", seconds: TIMES.incendiaryFlame, display: "5.5 s", detail: "Convar inferno_flame_lifetime_incendiary 5.5. Valve reduced the incendiary’s duration in the 23 May 2024 update.", source: "convars" },
  { group: "Utility", name: "Molotov / Incendiary air burst", seconds: TIMES.fireAirBurst, display: "2 s", detail: "A fire grenade that has not hit the world detonates in the air after molotov_throw_detonate_time 2.0 seconds.", source: "convars" },
  { group: "Utility", name: "Zeus x27 recharge", seconds: TIMES.zeusRecharge, display: "30 s", detail: "The Zeus is reusable after a 30 second recharge (release notes, 7 Feb 2024; mp_taser_recharge_time 30).", source: "notes" },
  { group: "Match", name: "Halftime", seconds: TIMES.halftime, display: "15 s", detail: "Default mp_halftime_duration 15 (target duration; shortened if team intros play).", source: "convars" },
  { group: "Match", name: "Technical timeout", seconds: TIMES.technicalTimeout, display: "2:00", detail: "mp_technical_timeout_duration_s 120, one per team (mp_technical_timeout_per_team 1).", source: "cfg" },
];
