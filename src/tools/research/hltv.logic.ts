/**
 * UNOFFICIAL rating estimates. Nothing here is HLTV's own calculation.
 *
 * Rating 1.0: the formula HLTV published in 2010 ("What is that rating thing in stats?"), with the average constants
 * as they were published on HLTV's formula page and are widely quoted:
 *   Rating = (KillRating + 0.7 × SurvivalRating + RoundsWithMultipleKillsRating) / 2.7
 *   KillRating = Kills / Rounds / 0.679
 *   SurvivalRating = (Rounds − Deaths) / Rounds / 0.317
 *   RoundsWithMultipleKillsRating = (1K + 4·2K + 9·3K + 16·4K + 25·5K) / Rounds / 1.277
 *
 * 2.0-style approximation: a community linear regression (dave, "Reverse Engineering the HLTV 2.0 Rating", 2021)
 *   Rating ≈ 0.0073·KAST + 0.3591·KPR − 0.5329·DPR + 0.2372·Impact + 0.0032·ADR + 0.1587
 *   Impact ≈ 2.13·KPR + 0.42·APR − 0.41   (same author's "dirty" approximation, used only when Impact is not supplied)
 * HLTV's 2.0/2.1/3.0 formulas are proprietary; this is a fit to published numbers, not the real thing.
 */

export const R1 = { avgKpr: 0.679, avgSpr: 0.317, avgRmk: 1.277, survivalWeight: 0.7, divisor: 2.7 } as const;
export const R2 = { kast: 0.0073, kpr: 0.3591, dpr: -0.5329, impact: 0.2372, adr: 0.0032, intercept: 0.1587, impKpr: 2.13, impApr: 0.42, impIntercept: -0.41 } as const;

export type RatingInput = {
  rounds: number;
  kills: number;
  deaths: number;
  /** Rounds in which the player got exactly 1, 2, 3, 4 and 5 kills. */
  k1?: number; k2?: number; k3?: number; k4?: number; k5?: number;
  assists?: number;
  adr?: number;
  /** KAST as a percentage, 0–100. */
  kast?: number;
  /** Impact rating if you have it (e.g. from a stats page); otherwise it is approximated from KPR and APR. */
  impact?: number;
};

export type Rating1 = { rating: number; killRating: number; survivalRating: number; multiKillRating: number; kpr: number; spr: number; rmk: number };
export type Rating2 = { rating: number; impact: number; impactEstimated: boolean; kpr: number; dpr: number; apr: number };
export type RatingResult = { ok: true; r1: Rating1 | null; r1Missing: string | null; r2: Rating2 | null; r2Missing: string | null } | { ok: false; error: string };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const nonNegInt = (v: unknown) => isNum(v) && v >= 0 && Number.isInteger(v);

export function rating1(i: RatingInput): Rating1 {
  const { rounds, kills, deaths } = i;
  const k = [i.k1 ?? 0, i.k2 ?? 0, i.k3 ?? 0, i.k4 ?? 0, i.k5 ?? 0];
  const kpr = kills / rounds;
  const spr = (rounds - deaths) / rounds;
  const rmk = (k[0] + 4 * k[1] + 9 * k[2] + 16 * k[3] + 25 * k[4]) / rounds;
  const killRating = kpr / R1.avgKpr;
  const survivalRating = spr / R1.avgSpr;
  const multiKillRating = rmk / R1.avgRmk;
  return { rating: (killRating + R1.survivalWeight * survivalRating + multiKillRating) / R1.divisor, killRating, survivalRating, multiKillRating, kpr, spr, rmk };
}

export function rating2Approx(i: RatingInput): Rating2 {
  const kpr = i.kills / i.rounds, dpr = i.deaths / i.rounds, apr = (i.assists ?? 0) / i.rounds;
  const impactEstimated = !isNum(i.impact);
  const impact = impactEstimated ? R2.impKpr * kpr + R2.impApr * apr + R2.impIntercept : (i.impact as number);
  const rating = R2.kast * (i.kast as number) + R2.kpr * kpr + R2.dpr * dpr + R2.impact * impact + R2.adr * (i.adr as number) + R2.intercept;
  return { rating, impact, impactEstimated, kpr, dpr, apr };
}

export function estimate(i: RatingInput): RatingResult {
  if (!nonNegInt(i.rounds) || i.rounds < 1) return { ok: false, error: "Rounds must be a whole number of at least 1." };
  if (!nonNegInt(i.kills)) return { ok: false, error: "Kills must be a whole number of 0 or more." };
  if (!nonNegInt(i.deaths)) return { ok: false, error: "Deaths must be a whole number of 0 or more." };
  if (i.deaths > i.rounds) return { ok: false, error: "Deaths cannot be higher than rounds played: you can die at most once per round." };
  if (i.kills > i.rounds * 5) return { ok: false, error: "Kills cannot exceed five per round." };
  const ks = [i.k1, i.k2, i.k3, i.k4, i.k5];
  for (const v of ks) if (v !== undefined && !nonNegInt(v)) return { ok: false, error: "Multi-kill round counts must be whole numbers of 0 or more." };
  if (i.assists !== undefined && !nonNegInt(i.assists)) return { ok: false, error: "Assists must be a whole number of 0 or more." };
  if (i.adr !== undefined && (!isNum(i.adr) || i.adr < 0 || i.adr > 500)) return { ok: false, error: "ADR must be between 0 and 500." };
  if (i.kast !== undefined && (!isNum(i.kast) || i.kast < 0 || i.kast > 100)) return { ok: false, error: "KAST is a percentage between 0 and 100." };
  if (i.impact !== undefined && (!isNum(i.impact) || i.impact < -5 || i.impact > 10)) return { ok: false, error: "Impact looks out of range; leave it empty to estimate it." };

  let r1: Rating1 | null = null, r1Missing: string | null = null;
  const anyK = ks.some((v) => v !== undefined);
  if (!anyK) r1Missing = "Enter the 1K–5K round counts for Rating 1.0 (use 0 where none).";
  else {
    const k = ks.map((v) => v ?? 0);
    const roundsWithKills = k.reduce((a, b) => a + b, 0);
    const killsFromRounds = k[0] + 2 * k[1] + 3 * k[2] + 4 * k[3] + 5 * k[4];
    if (roundsWithKills > i.rounds) r1Missing = "The 1K–5K round counts add up to more rounds than were played.";
    else if (killsFromRounds !== i.kills) r1Missing = `The 1K–5K rounds account for ${killsFromRounds} kills but you entered ${i.kills}. Each kill belongs to exactly one of these rounds.`;
    else r1 = rating1(i);
  }

  let r2: Rating2 | null = null, r2Missing: string | null = null;
  if (i.adr === undefined || i.kast === undefined) r2Missing = "Enter ADR and KAST to see the 2.0-style approximation.";
  else r2 = rating2Approx(i);
  return { ok: true, r1, r1Missing, r2, r2Missing };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
