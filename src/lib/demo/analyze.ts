import { MAPS } from "../match-review";

/**
 * Demo analysis: pure mapping from the parser's raw events (worker/demo-parse.cjs) to the derived results we store.
 *
 * Only derived statistics leave this module. Other players appear by the in-game name the demo recorded, never by
 * SteamID, and nothing here judges or labels anyone: these are match statistics for the uploader's own review.
 *
 * Definitions (stated on the results page too):
 *  - Kills count enemy kills only (team kills are listed separately). Deaths include suicides and world damage.
 *  - Assists are kill assists; flash assists are counted separately.
 *  - Damage is health damage to enemies, capped at the victim's remaining health (overkill is not counted).
 *  - ADR = damage / rounds played. HS% = headshot kills / kills.
 *  - KAST = share of rounds with a Kill, an Assist (kill or flash), Survival, or a Traded death.
 *  - Trade: a kill on the enemy who killed a teammate within the previous 5 seconds. The teammate's death is "traded".
 *  - Opening duel: the first enemy kill of a round (won by the killer, lost by the victim).
 */

export const TRADE_WINDOW_SEC = 5;
export const RESULT_VERSION = 1;

// ——— raw input (what the parser process prints) ———

export type RawEvent = Record<string, unknown>;
export type RawDemo = {
  v: number;
  parser?: string;
  header: { map_name?: string; patch_version?: string; demo_version_name?: string };
  tickRate?: number;
  players: { name: string; steamid: string; team_number: number }[];
  events: Record<string, RawEvent[]>;
  roundTeams: { tick: number; steamid: string; name: string; team_num: number; score: number }[];
};

// ——— derived output (stored as JSON on DemoAnalysis.result) ———

export type TeamKey = "A" | "B";
export type Side = "T" | "CT";

export type PlayerStats = {
  slot?: number; reportable?: boolean;
  name: string; team: TeamKey; isYou: boolean; roundsPlayed: number;
  kills: number; deaths: number; assists: number; flashAssists: number; teamKills: number;
  damage: number; adr: number | null; kd: number | null; headshots: number; hsPct: number | null;
  kastRounds: number; kast: number | null;
  openingWins: number; openingLosses: number; tradeKills: number; tradedDeaths: number;
  utility: { flash: number; he: number; smoke: number; molotov: number }; utilityDamage: number;
  enemiesFlashed: number; teammatesFlashed: number;
  multiKills: { k2: number; k3: number; k4: number; k5: number };
};

export type KillRow = {
  attackerSlot?: number; turn4?: number;
  context?: {
    teammateHitMs: number | null; victimShotMs: number | null; victimSoundMs: number | null;
    ownHitMs: number | null; fireLagMs: number | null; alignmentMs: number | null;
    preAimDegrees: number | null; penetrationCount: number; burstShots: number;
  };
  round: number; tick: number; sec: number | null;
  attacker: string | null; victim: string; assister: string | null; flashAssist: boolean;
  attackerTeam: TeamKey | null; victimTeam: TeamKey | null;
  weapon: string; headshot: boolean; wallbang: boolean; throughSmoke: boolean; noscope: boolean; attackerBlind: boolean;
  teamKill: boolean; opening: boolean; trade: boolean; tradedDeath: boolean;
};

export type RoundRow = {
  n: number; winner: TeamKey | null; winnerSide: Side | null; reason: string | null; durationSec: number | null;
  sides: { A: Side | null; B: Side | null };
  bombPlanted: { by: string | null; sec: number | null } | null; bombDefused: { by: string | null } | null; bombExploded: boolean;
  kills: { A: number; B: number }; opening: { killer: string | null; victim: string; killerTeam: TeamKey | null } | null;
};

export type DemoResult = {
  version: number;
  map: string; mapSlug: string; tickRate: number; rounds: number;
  teams: { key: TeamKey; startSide: Side; score: number; players: string[] }[];
  you: { name: string; team: TeamKey } | null;
  score: { you: number; opponents: number } | null;
  timeline: RoundRow[];
  kills: KillRow[];
  players: PlayerStats[];
  notes: string[];
};

// ——— small coercion helpers (the parser's output is treated as untrusted input) ———

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const bool = (v: unknown): boolean => v === true || v === 1 || v === "true";
const sid = (v: unknown): string | null => { const s = typeof v === "string" ? v : typeof v === "number" || typeof v === "bigint" ? String(v) : ""; return /^\d{1,20}$/.test(s) && s !== "0" ? s : null; };
const name = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 64) : "") || "unknown";
const side = (v: unknown): Side | null => { if (v === 3 || v === "3" || v === "CT" || v === "ct") return "CT"; if (v === 2 || v === "2" || v === "T" || v === "t") return "T"; return null; };
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

export const ADR = (damage: number, rounds: number): number | null => (rounds > 0 ? r1(damage / rounds) : null);
export const PCT = (part: number, whole: number): number | null => (whole > 0 ? r1((100 * part) / whole) : null);

/** "de_mirage" → "mirage" when it is one of the After Match Review maps, otherwise "other". */
export function mapSlug(mapName: string): string {
  const s = mapName.toLowerCase().replace(/^(de|cs|ar|dz|gd)_/, "");
  return (MAPS as readonly string[]).includes(s) ? s : "other";
}

const REASONS: Record<string, string> = {
  ct_killed: "Terrorists eliminated the CTs", t_killed: "CTs eliminated the Terrorists", bomb_exploded: "Bomb exploded", bomb_defused: "Bomb defused",
  target_saved: "Time ran out", target_bombed: "Bomb exploded", terrorists_win: "Terrorists won", cts_win: "CTs won",
  t_surrender: "Terrorists surrendered", ct_surrender: "CTs surrendered", draw: "Draw", hostages_rescued: "Hostages rescued",
  // Numeric reason codes (CS2 RoundEndReason).
  "1": "Bomb exploded", "7": "Bomb defused", "8": "Terrorists eliminated the CTs", "9": "CTs eliminated the Terrorists", "10": "Draw", "12": "Time ran out", "17": "Terrorists surrendered", "18": "CTs surrendered",
};
export function reasonLabel(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const k = String(v).toLowerCase();
  return REASONS[k] ?? (/^[a-z_]{1,40}$/.test(k) ? k.replace(/_/g, " ") : null);
}

const GRENADES: Record<string, keyof PlayerStats["utility"]> = { flashbang_detonate: "flash", hegrenade_detonate: "he", smokegrenade_detonate: "smoke", inferno_startburn: "molotov" };
const UTILITY_DAMAGE = new Set(["hegrenade", "inferno", "molotov", "incgrenade"]);

type Acc = Omit<PlayerStats, "adr" | "kd" | "hsPct" | "kast" | "isYou" | "team"> & { key: string; team: TeamKey | null };

/**
 * Full analysis. `ownSteamId` is the uploader's SteamID64 (from their account); it is used only to mark their own
 * player row and is not stored in the result.
 */
export function analyzeDemo(raw: RawDemo, ownSteamId: string | null, onSlot?: (slot:number, key:string)=>void): DemoResult {
  const notes: string[] = [];
  const tickRate = num(raw.tickRate) && num(raw.tickRate)! > 0 ? num(raw.tickRate)! : 64;
  const ev = (n: string): RawEvent[] => (Array.isArray(raw.events?.[n]) ? raw.events[n] : []).filter((e) => e && typeof e === "object" && !bool(e.is_warmup_period) && num(e.tick) !== null);
  const tickOf = (e: RawEvent) => num(e.tick)!;

  // The match starts at the last begin_new_match (drops warm-up, knife rounds and restarts before it).
  const matchStart = Math.max(0, ...ev("begin_new_match").map(tickOf));
  const after = (n: string) => ev(n).filter((e) => tickOf(e) >= matchStart).sort((a, b) => tickOf(a) - tickOf(b));

  // Round windows: round r runs from its freeze-time end to the next one (post-round kills stay in their round).
  let starts = [...new Set(after("round_freeze_end").map(tickOf))].sort((a, b) => a - b);
  const roundEnds = after("round_end");
  if (!starts.length) {
    const ends = [...new Set(roundEnds.map(tickOf))];
    starts = ends.length ? [matchStart, ...ends.slice(0, -1).map((t) => t + 1)] : [];
    if (starts.length) notes.push("The demo has no freeze-time markers; rounds were split at round ends.");
  }
  const windowEnd = (r: number) => (r < starts.length ? starts[r] : Number.POSITIVE_INFINITY);

  // Snapshots: every player's side and team score at round boundaries.
  const snaps = new Map<number, { steamid: string; name: string; side: Side | null; score: number }[]>();
  for (const s of Array.isArray(raw.roundTeams) ? raw.roundTeams : []) {
    const t = num(s?.tick); if (t === null || t < matchStart) continue;
    const id = sid(s.steamid) ?? `bot:${name(s.name)}`;
    const list = snaps.get(t) ?? []; list.push({ steamid: id, name: name(s.name), side: side(s.team_num), score: num(s.score) ?? 0 }); snaps.set(t, list);
  }
  const snapTicks = [...snaps.keys()].sort((a, b) => a - b);

  // Teams: A = the team that started on CT, B = the team that started on T. Players keep their team across side swaps.
  const teamOf = new Map<string, TeamKey>();
  const names = new Map<string, string>();
  const keyOf = (steam: unknown, nm: unknown) => sid(steam) ?? `bot:${name(nm)}`;
  for (const t of snapTicks) {
    const list = snaps.get(t)!;
    const known = list.filter((p) => p.side && teamOf.has(p.steamid));
    const sideTeam = new Map<Side, TeamKey>();
    for (const p of known) if (!sideTeam.has(p.side!)) sideTeam.set(p.side!, teamOf.get(p.steamid)!);
    if (!teamOf.size) { sideTeam.set("CT", "A"); sideTeam.set("T", "B"); }
    for (const p of list) {
      names.set(p.steamid, p.name);
      if (!teamOf.has(p.steamid) && p.side) { const tm = sideTeam.get(p.side) ?? (sideTeam.get(p.side === "CT" ? "T" : "CT") === "A" ? "B" : sideTeam.size ? "A" : undefined); if (tm) teamOf.set(p.steamid, tm); }
    }
  }
  for (const p of Array.isArray(raw.players) ? raw.players : []) { const k = keyOf(p.steamid, p.name); if (!names.has(k)) names.set(k, name(p.name)); if (!teamOf.has(k)) { const sd = side(p.team_number); if (sd && !snapTicks.length) teamOf.set(k, sd === "CT" ? "A" : "B"); } }
  if (!snapTicks.length) notes.push("Team scores were not available in this demo; teams are based on final sides.");

  const teamScoreAt = (t: number): Record<TeamKey, number> | null => {
    const list = snaps.get(t); if (!list) return null;
    const out: Partial<Record<TeamKey, number>> = {};
    for (const p of list) { const tm = teamOf.get(p.steamid); if (tm && p.side && out[tm] === undefined) out[tm] = p.score; }
    return out.A !== undefined || out.B !== undefined ? { A: out.A ?? 0, B: out.B ?? 0 } : null;
  };
  const sidesAt = (t: number): { A: Side | null; B: Side | null } => {
    const out: { A: Side | null; B: Side | null } = { A: null, B: null };
    for (const p of snaps.get(t) ?? []) { const tm = teamOf.get(p.steamid); if (tm && p.side && !out[tm]) out[tm] = p.side; }
    return out;
  };

  // ——— per-player accumulators ———
  // Match-local slots disambiguate duplicate display names without exposing Steam IDs.
  const slots = new Map<string,number>();
  function slot(key:string) {
    if (!slots.has(key)) { slots.set(key,slots.size); onSlot?.(slots.size-1,key); }
    return slots.get(key)!;
  }
  const acc = new Map<string, Acc>();
  const P = (key: string): Acc => {
    let a = acc.get(key);
    if (!a) {
      a = { key, name: names.get(key) ?? key.replace(/^bot:/, ""), team: teamOf.get(key) ?? null, roundsPlayed: 0, kills: 0, deaths: 0, assists: 0, flashAssists: 0, teamKills: 0, damage: 0, headshots: 0, kastRounds: 0, openingWins: 0, openingLosses: 0, tradeKills: 0, tradedDeaths: 0, utility: { flash: 0, he: 0, smoke: 0, molotov: 0 }, utilityDamage: 0, enemiesFlashed: 0, teammatesFlashed: 0, multiKills: { k2: 0, k3: 0, k4: 0, k5: 0 } };
      acc.set(key, a);
    }
    return a;
  };
  for (const k of teamOf.keys()) P(k);

  const R = starts.length;
  const timeline: RoundRow[] = [];
  const kills: KillRow[] = [];
  const deaths = after("player_death");
  const hurts = after("player_hurt");
  const shots = after("weapon_fire");
  const sounds = [...after("player_footstep"), ...after("player_sound")].sort((a,b)=>tickOf(a)-tickOf(b));
  const millis = (ticks:number) => Math.round(ticks * 1000 / tickRate);

  let prevScore: Record<TeamKey, number> = { A: 0, B: 0 };
  const tradeTicks = Math.round(TRADE_WINDOW_SEC * tickRate);

  for (let r = 1; r <= R; r++) {
    const start = starts[r - 1], end = windowEnd(r);
    const inR = (e: RawEvent) => tickOf(e) >= (r === 1 ? Math.min(matchStart, start) : start) && tickOf(e) < end;
    const sideSnap = snapTicks.filter((t) => t >= start && t < end)[0];
    const sides = sideSnap !== undefined ? sidesAt(sideSnap) : { A: null, B: null };
    const present = new Set((sideSnap !== undefined ? snaps.get(sideSnap)! : []).filter((p) => p.side).map((p) => p.steamid));
    const everyone = present.size ? present : new Set(teamOf.keys());
    for (const k of everyone) P(k).roundsPlayed++;

    // Winner: whose team score went up in this round's window; side and reason from round_end when present.
    const endEv = roundEnds.find(inR);
    const lastSnap = snapTicks.filter((t) => t >= start && t < end).pop();
    const score = lastSnap !== undefined ? teamScoreAt(lastSnap) : null;
    let winner: TeamKey | null = null;
    if (score) { if (score.A > prevScore.A) winner = "A"; else if (score.B > prevScore.B) winner = "B"; prevScore = score; }
    let winnerSide: Side | null = endEv ? side(endEv.winner) : null;
    if (!winner && winnerSide) winner = sides.A === winnerSide ? "A" : sides.B === winnerSide ? "B" : null;
    if (!winnerSide && winner) winnerSide = sides[winner];
    const endTick = endEv ? tickOf(endEv) : null;

    // Kills and deaths.
    const rd = deaths.filter(inR);
    const roundShots = shots.filter(inR), roundSounds = sounds.filter(inR), roundHurts = hurts.filter(inR);
    const killsThisRound = new Map<string, number>();
    const involved = new Set<string>(); // KAST: K, A or T
    const died = new Set<string>();
    let opening: RoundRow["opening"] = null;
    const roundKills: KillRow[] = [];
    for (const e of rd) {
      const vKey = keyOf(e.user_steamid, e.user_name);
      const aSteam = sid(e.attacker_steamid);
      const aKey = aSteam || (typeof e.attacker_name === "string" && e.attacker_name) ? keyOf(e.attacker_steamid, e.attacker_name) : null;
      const vSide = side(e.user_team_num), aSide = side(e.attacker_team_num);
      const self = !aKey || aKey === vKey;
      const teamKill = !self && vSide !== null && vSide === aSide;
      const v = P(vKey); v.deaths++; died.add(vKey);
      let isOpening = false;
      if (!self && !teamKill && aKey) {
        const a = P(aKey); a.kills++; involved.add(aKey);
        killsThisRound.set(aKey, (killsThisRound.get(aKey) ?? 0) + 1);
        if (bool(e.headshot)) a.headshots++;
        if (!opening) { opening = { killer: a.name, victim: v.name, killerTeam: teamOf.get(aKey) ?? null }; isOpening = true; a.openingWins++; v.openingLosses++; }
        const asKey = sid(e.assister_steamid) ? keyOf(e.assister_steamid, e.assister_name) : null;
        if (asKey && asKey !== aKey && side(e.assister_team_num) !== vSide) { const as = P(asKey); if (bool(e.assistedflash)) as.flashAssists++; else as.assists++; involved.add(asKey); }
      } else if (teamKill && aKey) P(aKey).teamKills++;
      const asName = sid(e.assister_steamid) ? name(e.assister_name) : null;
      const victim = sid(e.user_steamid);
      const tick = tickOf(e);
      const fire = num(e.fireTick);
      const linked = fire !== null && fire >= start && fire <= tick && tick-fire <= 2;
      const anchor = linked ? fire : tick;
      const prior = (rows:RawEvent[], matches:(row:RawEvent)=>boolean) => {
        for (let i=rows.length-1; i>=0; i--) {
          const dt = anchor-tickOf(rows[i]);
          if (dt > 5*tickRate) break;
          if (dt > 0 && matches(rows[i])) return millis(dt);
        }
        return null;
      };
      const angles = Array.isArray(e.bearings) && e.bearings.length === 9 ? e.bearings : [];
      const angle = (i:number) => {
        const v = num(angles[i]);
        return linked && anchor-(8-i)*4 >= start && v !== null && v>=0 && v<=180 ? v : null;
      };
      // Last uninterrupted run of near-bearing samples before the shot.
      // Exclude the fire tick itself so recoil does not fabricate alignment.
      let alignmentMs:number|null = null;
      for (let i=7; i>=0; i--) {
        const offset = angle(i);
        if (offset === null || offset > 3) break;
        alignmentMs = millis((8-i)*4);
      }
      const context:KillRow["context"] = {
        teammateHitMs: prior(roundHurts, h => !!victim && sid(h.user_steamid) === victim &&
          !!sid(h.attacker_steamid) && sid(h.attacker_steamid) !== aSteam && !!aSide &&
          side(h.attacker_team_num) === aSide && (num(h.dmg_health) ?? 0)>0),
        ownHitMs: prior(roundHurts, h => !!victim && !!aSteam && sid(h.user_steamid) === victim &&
          sid(h.attacker_steamid)===aSteam && (num(h.dmg_health)??0)>0),
        victimShotMs: prior(roundShots, h => !!victim && sid(h.user_steamid)===victim &&
          !/knife|grenade|molotov|flashbang|decoy|c4|bayonet/i.test(String(h.weapon))),
        victimSoundMs: prior(roundSounds, h => !!victim && sid(h.user_steamid)===victim),
        fireLagMs: linked ? millis(tick-anchor) : null, alignmentMs,
        preAimDegrees: angle(4), penetrationCount: Math.max(0, Math.floor(num(e.penetrated) ?? 0)),
        burstShots: roundShots.filter(h => !!aSteam && sid(h.user_steamid)===aSteam &&
          tickOf(h) < anchor && anchor-tickOf(h) <= tickRate/2 &&
          String(h.weapon).replace(/^weapon_/,"") === String(e.weapon).replace(/^weapon_/,"")).length,
      };
      roundKills.push({
        context,
        round: r, tick: tickOf(e), sec: r1((tickOf(e) - start) / tickRate),
        ...(aKey && !self ? { attackerSlot: slot(aKey) } : {}),
        ...(typeof e.turn4 === "number" && e.turn4 >= 0 && e.turn4 <= 180 ? { turn4:e.turn4 } : {}),
        attacker: aKey && !self ? names.get(aKey) ?? name(e.attacker_name) : null, victim: v.name, assister: asName, flashAssist: !!asName && bool(e.assistedflash),
        attackerTeam: aKey && !self ? teamOf.get(aKey) ?? null : null, victimTeam: teamOf.get(vKey) ?? null,
        weapon: typeof e.weapon === "string" ? e.weapon.slice(0, 40) : "unknown", headshot: bool(e.headshot), wallbang: (num(e.penetrated) ?? 0) > 0,
        throughSmoke: bool(e.thrusmoke), noscope: bool(e.noscope), attackerBlind: bool(e.attackerblind), teamKill, opening: isOpening, trade: false, tradedDeath: false,
      });
      (roundKills[roundKills.length - 1] as KillRow & { _a?: string | null; _v?: string })._a = self ? null : aKey;
      (roundKills[roundKills.length - 1] as KillRow & { _a?: string | null; _v?: string })._v = vKey;
    }
    // Trades: a kill on someone who killed the killer's teammate within the window.
    for (let i = 0; i < roundKills.length; i++) {
      const k = roundKills[i] as KillRow & { _a?: string | null; _v?: string };
      if (!k._a || k.teamKill) continue;
      for (let j = i - 1; j >= 0; j--) {
        const prev = roundKills[j] as KillRow & { _a?: string | null; _v?: string };
        if (k.tick - prev.tick > tradeTicks) break;
        if (prev._a === k._v && !prev.teamKill && prev._v && teamOf.get(prev._v) !== undefined && teamOf.get(prev._v) === teamOf.get(k._a)) {
          if (!k.trade) { k.trade = true; P(k._a).tradeKills++; }
          if (!prev.tradedDeath) { prev.tradedDeath = true; P(prev._v).tradedDeaths++; involved.add(prev._v); }
        }
      }
    }
    for (const k of roundKills) { const x = k as KillRow & { _a?: string | null; _v?: string }; delete x._a; delete x._v; kills.push(k); }
    for (const [k, n] of killsThisRound) { const m = P(k).multiKills; if (n >= 5) m.k5++; else if (n === 4) m.k4++; else if (n === 3) m.k3++; else if (n === 2) m.k2++; }
    for (const k of everyone) if (involved.has(k) || !died.has(k)) P(k).kastRounds++;

    // Damage, capped at the victim's remaining health.
    const hp = new Map<string, number>();
    for (const e of hurts.filter(inR)) {
      const vKey = keyOf(e.user_steamid, null), aSteam = sid(e.attacker_steamid);
      const dmg = Math.max(0, num(e.dmg_health) ?? 0), left = Math.max(0, num(e.health) ?? 0);
      const before = hp.get(vKey) ?? 100;
      const applied = Math.min(dmg, before);
      hp.set(vKey, left);
      if (!aSteam || aSteam === sid(e.user_steamid)) continue;
      const vs = side(e.user_team_num), as = side(e.attacker_team_num);
      if (vs !== null && vs === as) continue;
      const a = P(aSteam);
      a.damage += applied;
      if (typeof e.weapon === "string" && UTILITY_DAMAGE.has(e.weapon)) a.utilityDamage += applied;
    }

    // Bomb.
    const planted = after("bomb_planted").find(inR), defused = after("bomb_defused").find(inR), exploded = after("bomb_exploded").find(inR);
    timeline.push({
      n: r, winner, winnerSide, reason: endEv ? reasonLabel(endEv.reason) : exploded ? "Bomb exploded" : defused ? "Bomb defused" : null,
      durationSec: endTick !== null ? r1((endTick - start) / tickRate) : null, sides,
      bombPlanted: planted ? { by: sid(planted.user_steamid) ? names.get(keyOf(planted.user_steamid, planted.user_name)) ?? name(planted.user_name) : null, sec: r1((tickOf(planted) - start) / tickRate) } : null,
      bombDefused: defused ? { by: sid(defused.user_steamid) ? names.get(keyOf(defused.user_steamid, defused.user_name)) ?? name(defused.user_name) : null } : null,
      bombExploded: !!exploded,
      kills: { A: roundKills.filter((k) => !k.teamKill && k.attackerTeam === "A").length, B: roundKills.filter((k) => !k.teamKill && k.attackerTeam === "B").length },
      opening,
    });
  }
  if (roundEnds.length === 0 && R > 0) notes.push("This demo has no round-end events, so round end reasons and durations are not shown. Winners come from the team scores.");

  // Utility.
  for (const [ev2, kind] of Object.entries(GRENADES)) for (const e of after(ev2)) { const k = sid(e.user_steamid); if (k && acc.has(k)) P(k).utility[kind]++; }
  for (const e of after("player_blind")) {
    const a = sid(e.attacker_steamid), v = sid(e.user_steamid);
    if (!a || !v || a === v || !acc.has(a) || (num(e.blind_duration) ?? 0) <= 0) continue;
    const as = side(e.attacker_team_num), vs = side(e.user_team_num);
    if (as && vs && as === vs) P(a).teammatesFlashed++; else P(a).enemiesFlashed++;
  }

  const own = ownSteamId && acc.has(ownSteamId) ? ownSteamId : null;
  if (ownSteamId && !own) notes.push("Your Steam account is not in this demo, so no player is marked as you.");
  const players: PlayerStats[] = [...acc.values()]
    .filter((a) => a.team !== null || a.kills + a.deaths + a.damage > 0)
    .map((a) => ({
      slot: slot(a.key), name: a.name, team: a.team ?? "A", isYou: a.key === own, roundsPlayed: a.roundsPlayed,
      kills: a.kills, deaths: a.deaths, assists: a.assists, flashAssists: a.flashAssists, teamKills: a.teamKills,
      damage: a.damage, adr: ADR(a.damage, a.roundsPlayed), kd: a.deaths > 0 ? r2(a.kills / a.deaths) : null,
      headshots: a.headshots, hsPct: PCT(a.headshots, a.kills), kastRounds: a.kastRounds, kast: PCT(a.kastRounds, a.roundsPlayed),
      openingWins: a.openingWins, openingLosses: a.openingLosses, tradeKills: a.tradeKills, tradedDeaths: a.tradedDeaths,
      utility: a.utility, utilityDamage: a.utilityDamage, enemiesFlashed: a.enemiesFlashed, teammatesFlashed: a.teammatesFlashed, multiKills: a.multiKills,
    }))
    .sort((x, y) => (x.team === y.team ? y.kills - x.kills || y.damage - x.damage : x.team < y.team ? -1 : 1));

  const final = { A: timeline.filter((t) => t.winner === "A").length, B: timeline.filter((t) => t.winner === "B").length };
  const youTeam = own ? teamOf.get(own) ?? null : null;
  const mapName = typeof raw.header?.map_name === "string" ? raw.header.map_name.replace(/[^a-z0-9_]/gi, "").slice(0, 40) : "";
  return {
    version: RESULT_VERSION, map: mapName || "unknown", mapSlug: mapSlug(mapName), tickRate, rounds: R,
    teams: (["A", "B"] as TeamKey[]).map((k) => ({ key: k, startSide: k === "A" ? "CT" : "T", score: final[k], players: players.filter((p) => p.team === k).map((p) => p.name) })),
    you: own && youTeam ? { name: names.get(own) ?? "you", team: youTeam } : null,
    score: youTeam ? { you: final[youTeam], opponents: final[youTeam === "A" ? "B" : "A"] } : null,
    timeline, kills, players, notes,
  };
}

/** The uploader's own line, shaped for an After Match Review record. Null when they are not in the demo. */
export function ownMatchLine(r: DemoResult): { map: string; roundsWon: number; roundsLost: number; kills: number; deaths: number; assists: number; damage: number; kastRounds: number; headshots: number } | null {
  const me = r.players.find((p) => p.isYou);
  if (!me || !r.score) return null;
  return { map: r.mapSlug, roundsWon: r.score.you, roundsLost: r.score.opponents, kills: me.kills, deaths: me.deaths, assists: me.assists, damage: me.damage, kastRounds: me.kastRounds, headshots: me.headshots };
}
