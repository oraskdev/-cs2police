import { aggregate, byMap, insights, MAP_LABEL, MISTAKES, type MatchLike, type MistakeKey } from "./match-review";
import { KIND_LABEL, LOWER_IS_BETTER, type TrainingKind } from "./training/kinds";
import { personalBests, streaks, trainingDays, utcDay, type Rec } from "./training/stats";
import type { DemoResult, PlayerStats } from "./demo/analyze";
import type { LeetifyProfile } from "./leetify";
import { getTool } from "@/tools/registry";

/**
 * Builds the PLAYER DATA block the AI coach receives. Pure, so tests can check exactly what would be sent.
 *
 * Privacy rules enforced here (and tested): only numbers and fixed labels are emitted. Never a SteamID, account or
 * in-game name (the player's own or anyone else's from a demo), email, free-text note, file name or calendar date.
 * Time is expressed relative to `now` ("last 7 days"). Leetify values keep Leetify's own names and scales.
 */

export type DemoLine = Pick<PlayerStats, "roundsPlayed" | "kills" | "deaths" | "assists" | "flashAssists" | "damage" | "headshots" | "kastRounds" | "openingWins" | "openingLosses" | "tradeKills" | "tradedDeaths" | "utility" | "utilityDamage" | "enemiesFlashed"> & { map: string; won: number | null; lost: number | null; at: Date };
export type CoachData = {
  matches: (MatchLike & { playedAt: Date | string })[];
  demos: DemoLine[];
  training: Rec[];
  leetify: LeetifyProfile | null;
};
export const EMPTY_DATA: CoachData = { matches: [], demos: [], training: [], leetify: null };

/** The uploader's own line from each finished analysis (analyses where they were not found are skipped). */
export function demoLines(rows: { result: unknown; createdAt: Date; fileModifiedAt: Date | null }[]): DemoLine[] {
  const out: DemoLine[] = [];
  for (const r of rows) {
    const res = r.result as DemoResult | null;
    const me = res?.players?.find((p) => p.isYou);
    if (!res || !me) continue;
    out.push({
      map: res.mapSlug, won: res.score?.you ?? null, lost: res.score?.opponents ?? null, at: r.fileModifiedAt ?? r.createdAt,
      roundsPlayed: me.roundsPlayed, kills: me.kills, deaths: me.deaths, assists: me.assists, flashAssists: me.flashAssists, damage: me.damage, headshots: me.headshots,
      kastRounds: me.kastRounds, openingWins: me.openingWins, openingLosses: me.openingLosses, tradeKills: me.tradeKills, tradedDeaths: me.tradedDeaths,
      utility: me.utility, utilityDamage: me.utilityDamage, enemiesFlashed: me.enemiesFlashed,
    });
  }
  return out;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const mapLabel = (m: string) => MAP_LABEL[m as keyof typeof MAP_LABEL] ?? "Other";
const signed = (n: number, unit = "") => `${n > 0 ? "+" : ""}${n}${unit}`;
const DAY = 86_400_000;
const ts = (d: Date | string) => +new Date(d);

export type DemoAgg = { demos: number; rounds: number; kd: number | null; adr: number | null; kast: number | null; hsPct: number | null; openingWins: number; openingLosses: number; tradeKills: number; tradedDeaths: number; deaths: number; utilityPerRound: number | null; enemiesFlashedPerRound: number | null; utilityDamagePerRound: number | null; flashAssists: number };

export function demoAggregate(lines: DemoLine[]): DemoAgg {
  const s = { rounds: 0, kills: 0, deaths: 0, damage: 0, hs: 0, kast: 0, ow: 0, ol: 0, tk: 0, td: 0, util: 0, ef: 0, ud: 0, fa: 0 };
  for (const l of lines) {
    s.rounds += l.roundsPlayed; s.kills += l.kills; s.deaths += l.deaths; s.damage += l.damage; s.hs += l.headshots; s.kast += l.kastRounds;
    s.ow += l.openingWins; s.ol += l.openingLosses; s.tk += l.tradeKills; s.td += l.tradedDeaths; s.fa += l.flashAssists;
    s.util += l.utility.flash + l.utility.he + l.utility.smoke + l.utility.molotov; s.ef += l.enemiesFlashed; s.ud += l.utilityDamage;
  }
  const per = (n: number) => (s.rounds > 0 ? r2(n / s.rounds) : null);
  return {
    demos: lines.length, rounds: s.rounds, kd: s.deaths > 0 ? r2(s.kills / s.deaths) : null, adr: s.rounds > 0 ? r1(s.damage / s.rounds) : null,
    kast: s.rounds > 0 ? r1((100 * s.kast) / s.rounds) : null, hsPct: s.kills > 0 ? r1((100 * s.hs) / s.kills) : null,
    openingWins: s.ow, openingLosses: s.ol, tradeKills: s.tk, tradedDeaths: s.td, deaths: s.deaths, flashAssists: s.fa,
    utilityPerRound: per(s.util), enemiesFlashedPerRound: per(s.ef), utilityDamagePerRound: per(s.ud),
  };
}

function matchLine(label: string, ms: MatchLike[]): string {
  const a = aggregate(ms);
  return `${label}: ${a.matches} matches, win rate ${a.winRate ?? "n/a"}%, K/D ${a.kd ?? "n/a"}, ADR ${a.adr ?? "not entered"}${a.adr != null ? ` (${a.adrMatches} with damage)` : ""}, KAST ${a.kast != null ? `${a.kast}%` : "not entered"}, HS% ${a.hsPct ?? "not entered"}.`;
}

function delta(label: string, a: number | null, b: number | null, unit = ""): string | null {
  if (a == null || b == null) return null;
  return `${label} ${b}${unit} → ${a}${unit} (${signed(r1(a - b), unit)})`;
}

/** Trend between two windows of matches: newer `a` vs older `b`. Null when either side has fewer than `min` matches. */
export function matchTrend(a: MatchLike[], b: MatchLike[], min = 3): string | null {
  if (a.length < min || b.length < min) return null;
  const x = aggregate(a), y = aggregate(b);
  return [delta("win rate", x.winRate, y.winRate, "%"), delta("K/D", x.kd, y.kd), delta("ADR", x.adr, y.adr), delta("KAST", x.kast, y.kast, "%")].filter(Boolean).join("; ") || null;
}

type Rule = { when: boolean; slugs: string[]; why: string };

/** Tool and drill suggestions derived from the data, as registry slugs (only live tools are kept). */
export function suggestTools(d: CoachData): { path: string; title: string; why: string }[] {
  const m = aggregate(d.matches), dm = demoAggregate(d.demos);
  // Use whichever source covers more matches, and say which one in the reason.
  const demoAdr = dm.adr != null && (m.adr == null || dm.demos > m.adrMatches);
  const demoKast = dm.kast != null && (m.kast == null || dm.demos > m.kastMatches);
  const adr = demoAdr ? dm.adr : m.adr, kast = demoKast ? dm.kast : m.kast;
  const adrSrc = demoAdr ? "parsed demos" : "recorded matches", kastSrc = demoKast ? "parsed demos" : "recorded matches";
  const weakMap = insights(d.matches).find((i) => i.key.startsWith("weak_map:"));
  const tags = new Map<string, number>();
  for (const x of d.matches) for (const t of x.mistakes) tags.set(t, (tags.get(t) ?? 0) + 1);
  const tagged = (k: MistakeKey) => (tags.get(k) ?? 0) >= 2;
  const pbs = personalBests(d.training);
  const rules: Rule[] = [
    { when: adr != null && adr < 70, slugs: ["cs2-aim-trainer", "cs2-recoil-control-trainer"], why: `ADR ${adr} in ${adrSrc} is below 70` },
    { when: (dm.hsPct ?? m.hsPct ?? 100) < 35 || tagged("crosshair_placement"), slugs: ["cs2-aim-trainer", "cs2-practice-config-generator"], why: "headshot share or crosshair placement" },
    { when: tagged("spray_control") || (dm.adr != null && dm.kd != null && dm.kd < 0.9), slugs: ["cs2-spray-pattern-trainer", "cs2-recoil-control-trainer"], why: "spray control" },
    { when: kast != null && kast < 68, slugs: ["cs2-gameplay-review", "cs2-callout-trainer"], why: `KAST ${kast}% in ${kastSrc} is below 68%` },
    { when: dm.deaths >= 10 && dm.tradedDeaths / dm.deaths < 0.2, slugs: ["cs2-gameplay-review", "cs2-map-callouts"], why: `only ${dm.tradedDeaths} of ${dm.deaths} deaths in demos were traded` },
    { when: dm.openingWins + dm.openingLosses >= 6 && dm.openingLosses > dm.openingWins * 1.5, slugs: ["reaction-time-test", "cs2-aim-trainer"], why: `opening duels ${dm.openingWins} won / ${dm.openingLosses} lost` },
    { when: (dm.utilityPerRound != null && dm.utilityPerRound < 1) || tagged("utility_unused") || tagged("bad_flashes"), slugs: ["cs2-smoke-lineup-trainer", "cs2-flashbang-lineup-trainer", "cs2-grenade-lineup-finder"], why: "utility usage" },
    { when: !!weakMap, slugs: ["cs2-map-callouts", "cs2-callout-trainer", "cs2-grenade-lineup-finder"], why: weakMap?.title ?? "" },
    { when: tagged("economy"), slugs: ["cs2-economy-calculator", "cs2-buy-round-planner"], why: "economy decisions" },
    { when: pbs.length === 0, slugs: ["cs2-aim-trainer", "reaction-time-test"], why: "no training results yet: start a baseline" },
  ];
  const seen = new Set<string>();
  const out: { path: string; title: string; why: string }[] = [];
  for (const r of rules) {
    if (!r.when) continue;
    for (const s of r.slugs) {
      const t = getTool(s);
      if (!t || t.status !== "live" || seen.has(s)) continue;
      seen.add(s); out.push({ path: `/${s}`, title: t.name, why: r.why });
    }
  }
  return out.slice(0, 6);
}

/**
 * The full anonymous data block, with a source label on every section so the coach can say where a figure comes
 * from. `now` is injectable for tests.
 */
export function buildCoachContext(d: CoachData, now = Date.now()): string {
  const L: string[] = [];
  const ms = [...d.matches].sort((a, b) => ts(b.playedAt) - ts(a.playedAt));

  // 1. Recorded matches (After Match Review).
  L.push("SOURCE A — Recorded matches (After Match Review; numbers the player typed from the scoreboard or imported from their own demos):");
  if (!ms.length) L.push("No matches recorded yet.");
  else {
    const a = aggregate(ms);
    L.push(`Matches recorded: ${a.matches} (W ${a.wins} / L ${a.losses} / T ${a.ties}), win rate ${a.winRate ?? "n/a"}%.`);
    L.push(`K/D ${a.kd ?? "n/a"}, kills per round ${a.kpr ?? "n/a"}, ADR ${a.adr ?? "not entered"}${a.adr != null ? ` (${a.adrMatches} matches)` : ""}, KAST ${a.kast ?? "not entered"}${a.kast != null ? `% (${a.kastMatches} matches)` : ""}, HS% ${a.hsPct ?? "not entered"}.`);
    L.push("By map: " + byMap(ms).slice(0, 8).map(({ map, stats }) => `${mapLabel(map)} ${stats.matches} games, ${stats.winRate ?? "n/a"}% wins, K/D ${stats.kd ?? "n/a"}${stats.adr != null ? `, ADR ${stats.adr}` : ""}`).join("; ") + ".");
    if (ms.length >= 10) L.push(matchLine("Last 10 matches", ms.slice(0, 10)));
    const older = ms.slice(10, 20);
    const t10 = matchTrend(ms.slice(0, 10), older);
    if (t10) L.push(`Trend, last 10 matches vs the ${older.length} before: ${t10}.`);
    const tags = new Map<string, number>();
    for (const m of ms) for (const k of m.mistakes) tags.set(k, (tags.get(k) ?? 0) + 1);
    if (tags.size) L.push("Self-tagged issues: " + [...tags.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, n]) => `${MISTAKES[k as MistakeKey] ?? "other"} (${n})`).join("; ") + ".");
    const found = insights(ms).map((i) => `${i.title} — ${i.evidence}`);
    if (found.length) L.push("Rule-based findings: " + found.join(" | "));
  }

  // 2. Parsed demos.
  L.push("", "SOURCE B — Parsed demos (server-side analysis of the player's own uploaded CS2 demo files; the player's own line only):");
  if (!d.demos.length) L.push("No parsed demos. Do not claim to have analysed any demo or footage.");
  else {
    const g = demoAggregate(d.demos);
    L.push(`Demos analysed: ${g.demos} (${g.rounds} rounds). K/D ${g.kd ?? "n/a"}, ADR ${g.adr ?? "n/a"}, KAST ${g.kast ?? "n/a"}%, HS% ${g.hsPct ?? "n/a"}.`);
    L.push(`Opening duels: ${g.openingWins} won / ${g.openingLosses} lost. Trade kills ${g.tradeKills}; deaths traded by teammates ${g.tradedDeaths} of ${g.deaths}. Flash assists ${g.flashAssists}.`);
    L.push(`Utility per round: ${g.utilityPerRound ?? "n/a"} grenades, ${g.enemiesFlashedPerRound ?? "n/a"} enemies flashed, ${g.utilityDamagePerRound ?? "n/a"} utility damage.`);
    const maps = new Map<string, DemoLine[]>();
    for (const l of d.demos) maps.set(l.map, [...(maps.get(l.map) ?? []), l]);
    L.push("Demos by map: " + [...maps.entries()].map(([m, ls]) => { const x = demoAggregate(ls); return `${mapLabel(m)} ${ls.length} demos, ADR ${x.adr ?? "n/a"}, KAST ${x.kast ?? "n/a"}%, opening ${x.openingWins}-${x.openingLosses}`; }).join("; ") + ".");
  }

  // 3. Training tools.
  L.push("", "SOURCE C — CS2Police training results (browser training tools):");
  if (!d.training.length) L.push("No training results recorded.");
  else {
    const today = utcDay(now);
    const st = streaks(trainingDays(d.training), today);
    L.push(`Training sessions: ${d.training.length} on ${st.days} days; current daily streak ${st.current}, longest ${st.longest}.`);
    for (const pb of personalBests(d.training)) {
      const kind = pb.kind as TrainingKind;
      const recent = d.training.filter((r) => r.kind === kind && ts(r.at) >= now - 7 * DAY);
      const before = d.training.filter((r) => r.kind === kind && ts(r.at) < now - 7 * DAY && ts(r.at) >= now - 14 * DAY);
      const avg = (rs: Rec[]) => (rs.length ? r1(rs.reduce((s, r) => s + r.score, 0) / rs.length) : null);
      const wk = delta("7-day average", avg(recent), avg(before));
      L.push(`${KIND_LABEL[kind]}: ${pb.sessions} sessions, personal best ${r1(pb.best)}${LOWER_IS_BETTER[kind] ? " (lower is better)" : ""}${pb.previousBest !== null ? `, improved from ${r1(pb.previousBest)}` : ""}${wk ? `; ${wk}` : ""}.`);
    }
  }

  // 4. Leetify (public profile only; Leetify's own metrics, not recalculated).
  L.push("", "SOURCE D — Leetify public profile (Data Provided by Leetify; Leetify's own metric names and scales):");
  const lp = d.leetify;
  if (!lp) L.push("Not available (no public Leetify profile, or Leetify is switched off).");
  else {
    const v = (x: number | null, suffix = "") => (x == null ? "n/a" : `${r2(x)}${suffix}`);
    L.push(`Ratings: aim ${v(lp.rating.aim)}, positioning ${v(lp.rating.positioning)}, utility ${v(lp.rating.utility)}. Win rate ${lp.winrate != null ? `${r1(lp.winrate * 100)}%` : "n/a"} over ${lp.totalMatches ?? "n/a"} matches.`);
    L.push(`Reaction time ${v(lp.stats.reactionTimeMs, " ms")}, preaim ${v(lp.stats.preaim)}, head accuracy ${v(lp.stats.accuracyHead)}, spray accuracy ${v(lp.stats.sprayAccuracy)}, counter-strafing ${v(lp.stats.counterStrafing)}. Premier ${lp.ranks.premier ?? "n/a"}, FACEIT level ${lp.ranks.faceit ?? "n/a"}.`);
    const rm = lp.recentMatches.filter((m) => m.outcome);
    if (rm.length) L.push(`Recent Leetify matches: ${rm.filter((m) => m.outcome === "win").length} won of ${rm.length}; maps ${[...new Set(rm.map((m) => mapLabel((m.map ?? "").replace(/^de_/, ""))))].join(", ")}.`);
  }

  // 5. Weekly deltas (computed here, not by the model).
  const week = (from: number, to: number) => ms.filter((m) => ts(m.playedAt) >= from && ts(m.playedAt) < to);
  const thisWeek = week(now - 7 * DAY, now + DAY), lastWeek = week(now - 14 * DAY, now - 7 * DAY);
  const dThis = d.demos.filter((l) => ts(l.at) >= now - 7 * DAY).length;
  const tThis = d.training.filter((r) => ts(r.at) >= now - 7 * DAY).length, tLast = d.training.filter((r) => ts(r.at) >= now - 14 * DAY && ts(r.at) < now - 7 * DAY).length;
  L.push("", "WEEKLY CHANGE (last 7 days vs the 7 days before, computed by CS2Police):");
  L.push(`Matches ${thisWeek.length} vs ${lastWeek.length}; training sessions ${tThis} vs ${tLast}; demos analysed this week ${dThis}.`);
  const wt = matchTrend(thisWeek, lastWeek, 2);
  L.push(wt ? `Match stats: ${wt}.` : "Too few matches in one of the two weeks to compare match stats.");

  // 6. What kind of data exists (so the coach can be honest about its limits).
  const kinds = [ms.length ? "typed match statistics" : null, d.demos.length ? "parsed demo events" : null, d.training.length ? "training-tool results" : null, lp ? "Leetify profile metrics" : null].filter(Boolean);
  L.push("", `DATA AVAILABLE: ${kinds.length ? kinds.join(", ") : "none"}. No video or footage has been watched.${d.demos.length ? "" : " Only aggregate match metadata is available, not demo events."}`);

  const tools = suggestTools(d);
  if (tools.length) L.push("SUGGESTED CS2POLICE TOOLS (chosen by rules from the data above): " + tools.map((t) => `${t.path} (${t.title}; ${t.why})`).join("; ") + ".");
  return L.join("\n");
}

/** Which sources a block of data contains, for the UI ("based on…") and the Leetify attribution. */
export function dataSources(d: CoachData): { matches: number; demos: number; training: number; leetify: boolean } {
  return { matches: d.matches.length, demos: d.demos.length, training: d.training.length, leetify: !!d.leetify };
}
