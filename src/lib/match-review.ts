import { z } from "zod";

/**
 * After Match Review: pure statistics over matches the player entered themselves.
 * Every figure is computed only from the inputs given; a metric whose inputs are missing is null, never guessed.
 */

export const MAPS = ["ancient", "anubis", "dust2", "inferno", "mirage", "nuke", "overpass", "train", "vertigo", "office", "italy", "other"] as const;
export const MAP_LABEL: Record<(typeof MAPS)[number], string> = {
  ancient: "Ancient", anubis: "Anubis", dust2: "Dust II", inferno: "Inferno", mirage: "Mirage", nuke: "Nuke",
  overpass: "Overpass", train: "Train", vertigo: "Vertigo", office: "Office", italy: "Italy", other: "Other",
};
export const MODES = ["premier", "competitive", "wingman", "faceit", "scrim", "other"] as const;

/** Self-assessed mistake tags. Each maps to a training suggestion below. */
export const MISTAKES = {
  crosshair_placement: "Crosshair placement too low or off-angle",
  overpeeking: "Overpeeking or re-peeking the same angle",
  no_trade: "Died without being traded / too far from teammates",
  utility_unused: "Died with utility unused",
  bad_flashes: "Flashes blinded teammates or missed",
  economy: "Bad buy or force-buy decision",
  spray_control: "Lost sprays at mid range",
  positioning: "Caught out of position / rotated late",
  comms: "Missing or unclear communication",
  tilt: "Tilted or lost focus",
  clutch: "Lost winnable clutches",
  movement: "Moving while shooting / counter-strafing",
} as const;
export type MistakeKey = keyof typeof MISTAKES;

export const MATCH_INPUT = z.object({
  playedAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "must be a date"),
  map: z.enum(MAPS),
  mode: z.enum(MODES).default("premier"),
  roundsWon: z.number().int().min(0).max(30),
  roundsLost: z.number().int().min(0).max(30),
  kills: z.number().int().min(0).max(100),
  deaths: z.number().int().min(0).max(100),
  assists: z.number().int().min(0).max(100).default(0),
  damage: z.number().int().min(0).max(20000).nullable().optional(),
  kastRounds: z.number().int().min(0).max(60).nullable().optional(),
  headshots: z.number().int().min(0).max(100).nullable().optional(),
  mistakes: z.array(z.enum(Object.keys(MISTAKES) as [MistakeKey, ...MistakeKey[]])).max(12).default([]),
  notes: z.string().trim().max(2000).nullable().optional(),
}).superRefine((m, ctx) => {
  const rounds = m.roundsWon + m.roundsLost;
  if (rounds < 1) ctx.addIssue({ code: "custom", path: ["roundsWon"], message: "a match has at least one round" });
  if (m.kastRounds != null && m.kastRounds > rounds) ctx.addIssue({ code: "custom", path: ["kastRounds"], message: "KAST rounds cannot exceed rounds played" });
  if (m.headshots != null && m.headshots > m.kills) ctx.addIssue({ code: "custom", path: ["headshots"], message: "headshot kills cannot exceed kills" });
  if (m.damage != null && rounds > 0 && m.damage / rounds > 500) ctx.addIssue({ code: "custom", path: ["damage"], message: "more than 500 damage per round is not possible" });
  if (Date.parse(m.playedAt) > Date.now() + 86_400_000) ctx.addIssue({ code: "custom", path: ["playedAt"], message: "date is in the future" });
});
export type MatchInput = z.infer<typeof MATCH_INPUT>;

export type MatchLike = {
  map: string; result?: string; roundsWon: number; roundsLost: number; kills: number; deaths: number; assists: number;
  damage: number | null; kastRounds: number | null; headshots: number | null; mistakes: string[]; playedAt: Date | string;
};

export function resultOf(won: number, lost: number): "win" | "loss" | "tie" {
  return won > lost ? "win" : won < lost ? "loss" : "tie";
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

export type MatchStats = {
  rounds: number; kd: number | null; kdDiff: number; adr: number | null; kast: number | null; hsPct: number | null; kpr: number | null; result: "win" | "loss" | "tie";
};

/** Per-match statistics. K/D is null when there were no deaths (shown as "no deaths" instead of infinity). */
export function matchStats(m: MatchLike): MatchStats {
  const rounds = m.roundsWon + m.roundsLost;
  return {
    rounds,
    kd: m.deaths > 0 ? round2(m.kills / m.deaths) : null,
    kdDiff: m.kills - m.deaths,
    adr: m.damage != null && rounds > 0 ? round1(m.damage / rounds) : null,
    kast: m.kastRounds != null && rounds > 0 ? round1((100 * m.kastRounds) / rounds) : null,
    hsPct: m.headshots != null && m.kills > 0 ? round1((100 * m.headshots) / m.kills) : null,
    kpr: rounds > 0 ? round2(m.kills / rounds) : null,
    result: resultOf(m.roundsWon, m.roundsLost),
  };
}

export type Aggregate = {
  matches: number; wins: number; losses: number; ties: number; winRate: number | null; rounds: number;
  kills: number; deaths: number; kd: number | null; adr: number | null; adrMatches: number; kast: number | null; kastMatches: number;
  hsPct: number | null; kpr: number | null;
};

/**
 * Totals over many matches. ADR and KAST are round-weighted and use only the matches where they were entered,
 * and report how many matches that is, so a partial figure is never presented as covering everything.
 */
export function aggregate(ms: MatchLike[]): Aggregate {
  let wins = 0, losses = 0, ties = 0, rounds = 0, kills = 0, deaths = 0;
  let dmg = 0, dmgRounds = 0, adrMatches = 0, kastR = 0, kastRounds = 0, kastMatches = 0, hs = 0, hsKills = 0;
  for (const m of ms) {
    const r = m.roundsWon + m.roundsLost;
    const res = resultOf(m.roundsWon, m.roundsLost);
    if (res === "win") wins++; else if (res === "loss") losses++; else ties++;
    rounds += r; kills += m.kills; deaths += m.deaths;
    if (m.damage != null) { dmg += m.damage; dmgRounds += r; adrMatches++; }
    if (m.kastRounds != null) { kastR += m.kastRounds; kastRounds += r; kastMatches++; }
    if (m.headshots != null) { hs += m.headshots; hsKills += m.kills; }
  }
  const decided = wins + losses + ties;
  return {
    matches: ms.length, wins, losses, ties, winRate: decided ? round1((100 * wins) / decided) : null, rounds, kills, deaths,
    kd: deaths > 0 ? round2(kills / deaths) : null,
    adr: dmgRounds > 0 ? round1(dmg / dmgRounds) : null, adrMatches,
    kast: kastRounds > 0 ? round1((100 * kastR) / kastRounds) : null, kastMatches,
    hsPct: hsKills > 0 ? round1((100 * hs) / hsKills) : null,
    kpr: rounds > 0 ? round2(kills / rounds) : null,
  };
}

export function byMap(ms: MatchLike[]): { map: string; stats: Aggregate }[] {
  const groups = new Map<string, MatchLike[]>();
  for (const m of ms) groups.set(m.map, [...(groups.get(m.map) ?? []), m]);
  return [...groups.entries()].map(([map, list]) => ({ map, stats: aggregate(list) })).sort((a, b) => b.stats.matches - a.stats.matches);
}

/** Where each issue sends the player to practise. Only existing, working CS2Police pages. */
export const PRACTICE_LINKS: Record<string, { label: string; href: string }[]> = {
  crosshair_placement: [{ label: "Aim trainer", href: "/cs2-aim-trainer" }, { label: "Practice config", href: "/cs2-practice-config-generator" }],
  overpeeking: [{ label: "Gameplay review checklist", href: "/cs2-gameplay-review" }],
  no_trade: [{ label: "Gameplay review checklist", href: "/cs2-gameplay-review" }, { label: "Callout trainer", href: "/cs2-callout-trainer" }],
  utility_unused: [{ label: "Practice config (grenade trajectories)", href: "/cs2-practice-config-generator" }, { label: "Map callouts", href: "/cs2-map-callouts" }],
  bad_flashes: [{ label: "Practice config (grenade trajectories)", href: "/cs2-practice-config-generator" }],
  economy: [{ label: "Economy calculator", href: "/cs2-economy-calculator" }, { label: "Buy round planner", href: "/cs2-buy-round-planner" }],
  spray_control: [{ label: "Aim trainer", href: "/cs2-aim-trainer" }, { label: "Accuracy tracker", href: "/aim-accuracy-tracker" }],
  positioning: [{ label: "Map callouts", href: "/cs2-map-callouts" }, { label: "Callout trainer", href: "/cs2-callout-trainer" }],
  comms: [{ label: "Callout trainer", href: "/cs2-callout-trainer" }],
  tilt: [{ label: "Gameplay review checklist", href: "/cs2-gameplay-review" }],
  clutch: [{ label: "Round timers", href: "/cs2-round-timers" }, { label: "Gameplay review checklist", href: "/cs2-gameplay-review" }],
  movement: [{ label: "Aim trainer", href: "/cs2-aim-trainer" }, { label: "Reaction time test", href: "/reaction-time-test" }],
  low_adr: [{ label: "Aim trainer", href: "/cs2-aim-trainer" }, { label: "Accuracy tracker", href: "/aim-accuracy-tracker" }],
  low_kast: [{ label: "Gameplay review checklist", href: "/cs2-gameplay-review" }],
  weak_map: [{ label: "Map callouts", href: "/cs2-map-callouts" }, { label: "Callout trainer", href: "/cs2-callout-trainer" }],
};

export type Insight = { key: string; title: string; detail: string; evidence: string; practice: { label: string; href: string }[] };

/**
 * Recurring issues, from the player's own tags and numbers. Thresholds are deliberately simple and stated in the
 * output ("evidence"), so the player can see exactly why a suggestion appears. Needs at least 3 matches.
 */
export function insights(ms: MatchLike[]): Insight[] {
  if (ms.length < 3) return [];
  const out: Insight[] = [];
  const counts = new Map<string, number>();
  for (const m of ms) for (const k of new Set(m.mistakes)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const recurring = [...counts.entries()].filter(([, n]) => n >= Math.max(2, Math.ceil(ms.length * 0.3))).sort((a, b) => b[1] - a[1]);
  for (const [k, n] of recurring.slice(0, 4)) {
    const label = MISTAKES[k as MistakeKey];
    if (!label) continue;
    out.push({ key: k, title: label, detail: "You tagged this yourself in several recent matches.", evidence: `Tagged in ${n} of ${ms.length} matches.`, practice: PRACTICE_LINKS[k] ?? [] });
  }
  const a = aggregate(ms);
  if (a.adr != null && a.adrMatches >= 3 && a.adr < 65) out.push({ key: "low_adr", title: "Low damage per round", detail: "Your average damage per round is below about 65, a common benchmark for an impactful rifler.", evidence: `ADR ${a.adr} over ${a.adrMatches} matches with damage entered.`, practice: PRACTICE_LINKS.low_adr });
  if (a.kast != null && a.kastMatches >= 3 && a.kast < 65) out.push({ key: "low_kast", title: "Low round involvement (KAST)", detail: "In many rounds you neither got a kill or assist, nor survived, nor were traded. Playing closer to teammates usually lifts this.", evidence: `KAST ${a.kast}% over ${a.kastMatches} matches with KAST entered.`, practice: PRACTICE_LINKS.low_kast });
  for (const { map, stats } of byMap(ms)) {
    if (stats.matches >= 3 && stats.winRate != null && a.winRate != null && stats.winRate + 20 <= a.winRate) {
      out.push({ key: `weak_map:${map}`, title: `Weaker results on ${MAP_LABEL[map as (typeof MAPS)[number]] ?? map}`, detail: "Your win rate on this map is well below your overall win rate.", evidence: `${stats.winRate}% on this map vs ${a.winRate}% overall (${stats.matches} matches).`, practice: PRACTICE_LINKS.weak_map });
    }
  }
  return out;
}

/** A compact, anonymous summary for the AI coach: aggregates only, no names, IDs, dates or free-text notes. */
export function coachSummary(ms: MatchLike[]): string {
  if (!ms.length) return "No matches recorded yet.";
  const a = aggregate(ms);
  const lines = [
    `Matches recorded: ${a.matches} (W ${a.wins} / L ${a.losses} / T ${a.ties}), win rate ${a.winRate ?? "n/a"}%.`,
    `K/D ${a.kd ?? "n/a"}, kills per round ${a.kpr ?? "n/a"}, ADR ${a.adr ?? "not entered"}${a.adr != null ? ` (${a.adrMatches} matches)` : ""}, KAST ${a.kast ?? "not entered"}${a.kast != null ? `% (${a.kastMatches} matches)` : ""}, HS% ${a.hsPct ?? "not entered"}.`,
    "By map: " + byMap(ms).slice(0, 8).map(({ map, stats }) => `${map} ${stats.matches} games, ${stats.winRate ?? "n/a"}% wins, K/D ${stats.kd ?? "n/a"}`).join("; ") + ".",
  ];
  const tags = new Map<string, number>();
  for (const m of ms) for (const k of m.mistakes) tags.set(k, (tags.get(k) ?? 0) + 1);
  if (tags.size) lines.push("Self-tagged issues: " + [...tags.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, n]) => `${MISTAKES[k as MistakeKey] ?? k} (${n})`).join("; ") + ".");
  return lines.join("\n");
}
