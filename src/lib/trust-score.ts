/**
 * CS2Police Trust Score — our own, fully transparent estimate built only from public account signals.
 *
 * It is NOT Valve's Trust Factor (which nobody outside Valve can read), and it is neither proof of cheating
 * nor proof of fair play. The function is pure and deterministic: the same inputs always give the same
 * score, and every point added or removed is returned as a factor so the page can show it.
 *
 * Deliberately NOT an input: any in-game performance number (K/D, headshot %, accuracy, reaction time,
 * ratings, ranks, win rate). High skill is not evidence of cheating. The input type has no field for them.
 */

export type TrustBand = "established" | "typical" | "mixed" | "high_risk";
export type TrustConfidence = "high" | "medium" | "low";
export type TrustFactor = { key: string; label: string; effect: number; detail: string };

export type TrustInput = {
  /** Steam's public ban record. null = Steam did not return it (no score is possible without it). */
  bans: { vacBanned: boolean; numberOfVacBans: number; numberOfGameBans: number; daysSinceLastBan: number; communityBanned: boolean; economyBan: string } | null;
  /** Steam communityvisibilitystate (3 = public). null = unknown. */
  visibility: number | null;
  /** Whether the owner has set up a community profile. null = unknown. */
  profileConfigured: boolean | null;
  /** Account creation time, unix seconds. null = not shared. */
  accountCreated: number | null;
  steamLevel: number | null;
  /** Total CS2 playtime in minutes. null = not shared (never pass 0 for "unknown"). */
  cs2Minutes: number | null;
  gamesOwned: number | null;
  friendCount: number | null;
  /** Optional third-party match history (Leetify). Only the match count and listed platform bans are used. */
  matchHistory?: { totalMatches: number | null; firstMatchDate: string | null; bans: { platform: string; since: string | null }[] } | null;
};

export type TrustResult = {
  /** 0–100, or null when there is not enough public data to score. */
  score: number | null;
  band: TrustBand | null;
  bandLabel: string;
  confidence: TrustConfidence;
  factors: TrustFactor[];
  /** Human-readable names of the signals that were not available. */
  missing: string[];
  /** Set when a ban on record limits the maximum score. */
  cap: { max: number; reason: string } | null;
};

export const TRUST_BASE = 50;
export const TRUST_NAME = "CS2Police Trust Score";
export const TRUST_DISCLAIMER = "Our own estimate from public Steam data. Not Valve's Trust Factor, not proof of cheating or of fair play.";
export const TRUST_BANDS: { band: TrustBand; min: number; label: string }[] = [
  { band: "established", min: 75, label: "Established" },
  { band: "typical", min: 55, label: "Typical" },
  { band: "mixed", min: 35, label: "Mixed or limited signals" },
  { band: "high_risk", min: 0, label: "High risk signals" },
];
export const NOT_ENOUGH_DATA = "Not enough public data for a score";

/** Points by ban recency. Steam only reports days since the most recent ban of any kind. */
const BAN_TIERS = [
  { maxDays: 365, vac: -40, game: -35, cap: 30, text: "within the last year" },
  { maxDays: 365 * 3, vac: -30, game: -25, cap: 45, text: "1–3 years ago" },
  { maxDays: 365 * 7, vac: -20, game: -15, cap: 60, text: "3–7 years ago" },
  { maxDays: Infinity, vac: -12, game: -10, cap: 70, text: "more than 7 years ago" },
];

/** Tables of [exclusive upper bound, points, description]. Published verbatim in the methodology. */
const AGE_STEPS: [number, number, string][] = [[30, -15, "under 30 days"], [180, -8, "under 6 months"], [365, -3, "under 1 year"], [365 * 3, 4, "1–3 years"], [365 * 5, 8, "3–5 years"], [365 * 10, 12, "5–10 years"], [Infinity, 15, "10+ years"]];
const LEVEL_STEPS: [number, number, string][] = [[1, -5, "level 0"], [5, 0, "level 1–4"], [10, 2, "level 5–9"], [20, 4, "level 10–19"], [50, 6, "level 20–49"], [Infinity, 8, "level 50+"]];
const HOURS_STEPS: [number, number, string][] = [[10, -8, "under 10 hours"], [50, -4, "10–49 hours"], [200, 0, "50–199 hours"], [500, 4, "200–499 hours"], [1500, 7, "500–1,499 hours"], [Infinity, 10, "1,500+ hours"]];
const GAMES_STEPS: [number, number, string][] = [[2, -3, "0–1 games"], [5, 0, "2–4 games"], [20, 2, "5–19 games"], [100, 4, "20–99 games"], [Infinity, 5, "100+ games"]];
const FRIENDS_STEPS: [number, number, string][] = [[1, -2, "no friends listed"], [10, 0, "1–9 friends"], [50, 2, "10–49 friends"], [Infinity, 3, "50+ friends"]];
const MATCH_STEPS: [number, number, string][] = [[50, 0, "under 50 matches"], [200, 2, "50–199 matches"], [Infinity, 4, "200+ matches"]];

const step = (table: [number, number, string][], v: number) => table.find(([max]) => v < max) ?? table[table.length - 1];
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const validNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function bandFor(score: number): { band: TrustBand; label: string } {
  const b = TRUST_BANDS.find((x) => score >= x.min) ?? TRUST_BANDS[TRUST_BANDS.length - 1];
  return { band: b.band, label: b.label };
}

export function computeTrustScore(input: TrustInput, now: Date = new Date()): TrustResult {
  const factors: TrustFactor[] = [];
  const missing: string[] = [];
  let cap: TrustResult["cap"] = null;
  let known = 0; // optional history signals that were available
  const add = (key: string, label: string, effect: number, detail: string) => factors.push({ key, label, effect, detail });

  const b = input.bans;
  if (!b) missing.push("Steam ban record");
  else {
    const vac = b.vacBanned || b.numberOfVacBans > 0;
    const game = b.numberOfGameBans > 0;
    if (vac || game) {
      const tier = BAN_TIERS.find((t) => b.daysSinceLastBan < t.maxDays) ?? BAN_TIERS[BAN_TIERS.length - 1];
      const note = `Most recent ban ${plural(b.daysSinceLastBan, "day")} ago (${tier.text}). Steam reports bans for the whole account and does not say which game.`;
      if (vac) add("vac", "VAC ban on record", tier.vac - (b.numberOfVacBans > 1 ? 5 : 0), `${plural(Math.max(1, b.numberOfVacBans), "VAC ban")} reported by Steam. ${note}`);
      if (game) add("game_ban", "Game ban on record", tier.game - (b.numberOfGameBans > 1 ? 5 : 0), `${plural(b.numberOfGameBans, "game ban")} reported by Steam. ${note}`);
      cap = { max: tier.cap, reason: `A VAC or game ban ${tier.text} limits the score to ${tier.cap}.` };
    } else add("no_bans", "No VAC or game bans on record", 10, "Steam reports no VAC or game bans for this account. A clean record is not proof of fair play.");
    if (b.communityBanned) add("community_ban", "Steam Community ban", -15, "Steam reports a community ban on this account.");
    const eco = (b.economyBan || "none").toLowerCase();
    if (eco !== "none") add("economy_ban", "Trade / economy restriction", eco === "probation" ? -8 : -15, `Steam reports the economy status “${eco}”.`);
  }

  if (validNum(input.accountCreated) && input.accountCreated > 0) {
    known++;
    const days = Math.max(0, Math.floor((now.getTime() / 1000 - input.accountCreated) / 86400));
    const [, pts, text] = step(AGE_STEPS, days);
    add("age", "Account age", pts, `Account is ${text} old.`);
  } else missing.push("Account age");

  if (validNum(input.steamLevel)) { known++; const [, pts, text] = step(LEVEL_STEPS, input.steamLevel); add("level", "Steam level", pts, `Steam ${text}.`); }
  else missing.push("Steam level");

  if (validNum(input.cs2Minutes)) { known++; const [, pts, text] = step(HOURS_STEPS, input.cs2Minutes / 60); add("cs2_hours", "CS2 playtime", pts, `${cap1(text)} recorded in CS2 (includes CS:GO-era time).`); }
  else missing.push("CS2 playtime");

  if (validNum(input.gamesOwned)) { known++; const [, pts, text] = step(GAMES_STEPS, input.gamesOwned); add("games", "Games owned", pts, `${cap1(text)} on the account.`); }
  else missing.push("Games owned");

  if (validNum(input.friendCount)) { known++; const [, pts, text] = step(FRIENDS_STEPS, input.friendCount); add("friends", "Friends", pts, `${cap1(text)}.`); }
  else missing.push("Friend count");

  if (input.profileConfigured === true) add("profile_setup", "Community profile set up", 1, "The owner has configured a Steam Community profile.");
  else if (input.profileConfigured === false) add("profile_setup", "Community profile not set up", -4, "Steam reports that no community profile has been configured.");
  if (input.visibility === 3) add("visibility", "Public profile", 2, "The profile is public.");
  else if (input.visibility !== null) add("visibility", "Private or limited profile", 0, "Privacy is a normal choice and is not penalised. It only lowers the confidence of this estimate.");

  const mh = input.matchHistory;
  if (mh) {
    if (validNum(mh.totalMatches)) {
      known++;
      const [, pts, text] = step(MATCH_STEPS, mh.totalMatches);
      const since = mh.firstMatchDate && !Number.isNaN(Date.parse(mh.firstMatchDate)) ? ` First match ${new Date(mh.firstMatchDate).toISOString().slice(0, 10)}.` : "";
      add("match_history", "Match history (Leetify)", pts, `${cap1(text)} analysed by Leetify.${since} Only the number of matches is used, never how well they were played.`);
    }
    for (const ban of mh.bans.slice(0, 3)) {
      const since = ban.since && !Number.isNaN(Date.parse(ban.since)) ? ` since ${new Date(ban.since).toISOString().slice(0, 10)}` : "";
      add("leetify_ban", "Ban reported by Leetify", -15, `Leetify lists a ban on ${ban.platform}${since}. The reason is not stated and it has not been verified by CS2Police.`);
    }
  }

  const confidence: TrustConfidence = !b ? "low" : known >= 4 ? "high" : known >= 2 ? "medium" : "low";
  // Too little to say anything: no ban record, or nothing at all about the account's history.
  if (!b || known === 0) return { score: null, band: null, bandLabel: NOT_ENOUGH_DATA, confidence: "low", factors, missing, cap };

  const raw = TRUST_BASE + factors.reduce((n, f) => n + f.effect, 0);
  const score = Math.round(Math.max(0, Math.min(cap ? cap.max : 100, raw)));
  const { band, label } = bandFor(score);
  return { score, band, bandLabel: label, confidence, factors, missing, cap };
}

/** The published formula, rendered on the page so the score can be reproduced by hand. */
export const TRUST_METHOD: { heading: string; rows: string[] }[] = [
  { heading: "Start", rows: [`Every account starts at ${TRUST_BASE}. Points are added or removed for each signal below, then the result is limited to 0–100.`] },
  { heading: "Steam ban record", rows: [
    "No VAC or game bans on record: +10",
    ...BAN_TIERS.map((t) => `Most recent ban ${t.text}: VAC ban ${t.vac}, game ban ${t.game}, and the score cannot exceed ${t.cap}`),
    "More than one VAC ban, or more than one game ban: a further −5 each",
    "Steam Community ban: −15 · Economy status “banned”: −15 · “probation”: −8",
  ] },
  { heading: "Account age", rows: AGE_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`) },
  { heading: "Steam level", rows: LEVEL_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`) },
  { heading: "CS2 playtime", rows: HOURS_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`) },
  { heading: "Games owned", rows: GAMES_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`) },
  { heading: "Friends", rows: FRIENDS_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`) },
  { heading: "Profile", rows: ["Community profile set up: +1 · not set up: −4", "Public profile: +2 · private or limited: 0 (privacy is not penalised)"] },
  { heading: "Match history (Leetify, when a public profile exists)", rows: [...MATCH_STEPS.map(([, p, t]) => `${t}: ${fmt(p)}`), "Each platform ban listed by Leetify (up to 3): −15"] },
  { heading: "Bands", rows: TRUST_BANDS.map((b, i) => `${b.label}: ${b.min}–${i === 0 ? 100 : TRUST_BANDS[i - 1].min - 1}`) },
  { heading: "Confidence and missing data", rows: [
    "Confidence counts how many history signals were public (account age, Steam level, CS2 playtime, games owned, friends, match history): 4 or more = high, 2–3 = medium, 1 = low.",
    "A signal that is private adds and removes nothing. With no ban record, or with none of those signals, no score is shown.",
  ] },
  { heading: "Never used", rows: ["Kills, K/D, headshot %, accuracy, time to damage, ratings, ranks and win rate never change the score. Playing well is not a risk signal."] },
];

function fmt(p: number): string { return p > 0 ? `+${p}` : p < 0 ? `−${-p}` : "0"; }
export const formatEffect = fmt;
