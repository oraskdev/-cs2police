import { ECON } from "./economy.data";

export type Side = "T" | "CT";

/**
 * How a bomb-defusal round ended, independent of which team you are on.
 * - t_elimination: Terrorists killed every CT (bomb planted or not, and it did not need to explode).
 * - t_bomb: the bomb exploded.
 * - ct_elimination: CTs killed every Terrorist before a plant.
 * - ct_defuse: the bomb was planted and then defused.
 * - ct_time: the round timer ran out with no bomb planted.
 */
export type Ending = "t_elimination" | "t_bomb" | "ct_elimination" | "ct_defuse" | "ct_time";

export const ENDINGS: Record<Ending, { winner: Side; label: string; planted: boolean | "either" }> = {
  t_elimination: { winner: "T", label: "Terrorists win: all CTs eliminated", planted: "either" },
  t_bomb: { winner: "T", label: "Terrorists win: bomb exploded", planted: true },
  ct_elimination: { winner: "CT", label: "CTs win: all Terrorists eliminated (no plant)", planted: false },
  ct_defuse: { winner: "CT", label: "CTs win: bomb defused (Terrorists planted)", planted: true },
  ct_time: { winner: "CT", label: "CTs win: time expired (no plant)", planted: false },
};

export type RoundInput = {
  ending: Ending;
  /** Terrorists eliminated in the round (0-5). Only affects the CT $50-per-kill team award. */
  tKilled?: number;
};

export function otherSide(s: Side): Side {
  return s === "T" ? "CT" : "T";
}

/** Money every player on a losing team receives at a given loss-bonus level (0-4). */
export function lossBonus(level: number): number {
  const l = Math.min(ECON.maxLossLevel, Math.max(0, Math.trunc(level)));
  return ECON.loserBonusBase + ECON.loserBonusStep * l;
}

/** mp_consecutive_loss_aversion 1: a loss moves one step up the ladder, a win moves one step down. */
export function nextLossLevel(level: number, won: boolean): number {
  return won ? Math.max(0, level - 1) : Math.min(ECON.maxLossLevel, level + 1);
}

export function clampKills(n: number | undefined): number {
  if (n === undefined || !Number.isFinite(n)) return 0;
  return Math.min(5, Math.max(0, Math.trunc(n)));
}

export type TeamAward = {
  /** Team award paid to every player (for a T time-expiry loss: to players who died). */
  amount: number;
  /** Plain-language arithmetic, e.g. "$1,900 loss bonus + $600 plant bonus". */
  maths: string;
  /** Set when some players receive less than `amount` (surviving Ts after the clock runs out). */
  survivorAmount?: number;
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/** Team award for one side for one round, given that side's loss level BEFORE the round. */
export function teamAward(side: Side, ending: Ending, lossLevelBefore: number, tKilled = 0): TeamAward {
  const kills = clampKills(tKilled);
  const ctKillBonus = kills * ECON.ctTeamAwardPerKill;
  const won = ENDINGS[ending].winner === side;
  const lb = lossBonus(lossLevelBefore);
  if (side === "T") {
    if (ending === "t_elimination") return { amount: ECON.winElimination, maths: `${usd(ECON.winElimination)} elimination win` };
    if (ending === "t_bomb") return { amount: ECON.winBombExploded, maths: `${usd(ECON.winBombExploded)} bomb detonation win` };
    if (ending === "ct_defuse") return { amount: lb + ECON.plantedButDefused, maths: `${usd(lb)} loss bonus + ${usd(ECON.plantedButDefused)} planted-but-defused award` };
    if (ending === "ct_time") return { amount: lb, survivorAmount: 0, maths: `${usd(lb)} loss bonus for players who died; Terrorists who survive a time-expiry loss receive ${usd(0)}` };
    return { amount: lb, maths: `${usd(lb)} loss bonus` };
  }
  const base = won
    ? ending === "ct_defuse" ? ECON.winBombDefused : ending === "ct_time" ? ECON.winTimeExpired : ECON.winElimination
    : lb;
  const what = won ? (ending === "ct_defuse" ? "defuse win" : ending === "ct_time" ? "time-expired win" : "elimination win") : "loss bonus";
  const maths = kills > 0 ? `${usd(base)} ${what} + ${kills} x ${usd(ECON.ctTeamAwardPerKill)} for Terrorists eliminated` : `${usd(base)} ${what}`;
  return { amount: base + ctKillBonus, maths };
}

export type RoundRow = {
  round: number;
  half: 1 | 2;
  usSide: Side;
  ending: Ending;
  usWon: boolean;
  us: TeamAward;
  them: TeamAward;
  usLossLevelAfter: number;
  themLossLevelAfter: number;
  scoreUs: number;
  scoreThem: number;
};

export type MatchState = {
  rows: RoundRow[];
  scoreUs: number;
  scoreThem: number;
  /** Next round number to be played (1-24), or null when regulation is over. */
  nextRound: number | null;
  nextSide: Side | null;
  /** True when the next round is the first of a half: money and loss levels are reset. */
  nextIsHalfStart: boolean;
  usLossLevel: number;
  themLossLevel: number;
  /** What every player on your team is guaranteed next round, before kill rewards. */
  nextIfLoss: number;
  finished: boolean;
  result: "win" | "loss" | "draw" | null;
};

export function sideForRound(startSide: Side, round: number): Side {
  return round <= ECON.roundsPerHalf ? startSide : otherSide(startSide);
}

/**
 * Replays a regulation match (MR12) from your team's point of view.
 * Rounds after the match is decided, or beyond round 24, are ignored.
 */
export function simulateMatch(startSide: Side, rounds: RoundInput[]): MatchState {
  let usLoss: number = ECON.startingLossLevel;
  let themLoss: number = ECON.startingLossLevel;
  let scoreUs = 0;
  let scoreThem = 0;
  const rows: RoundRow[] = [];
  for (let i = 0; i < rounds.length && i < ECON.maxRounds; i++) {
    if (scoreUs >= ECON.roundsToWin || scoreThem >= ECON.roundsToWin) break;
    const round = i + 1;
    if (round === ECON.roundsPerHalf + 1) {
      usLoss = ECON.startingLossLevel;
      themLoss = ECON.startingLossLevel;
    }
    const usSide = sideForRound(startSide, round);
    const { ending } = rounds[i];
    const tKilled = clampKills(rounds[i].tKilled);
    const usWon = ENDINGS[ending].winner === usSide;
    const us = teamAward(usSide, ending, usLoss, tKilled);
    const them = teamAward(otherSide(usSide), ending, themLoss, tKilled);
    usLoss = nextLossLevel(usLoss, usWon);
    themLoss = nextLossLevel(themLoss, !usWon);
    if (usWon) scoreUs++; else scoreThem++;
    rows.push({ round, half: round <= ECON.roundsPerHalf ? 1 : 2, usSide, ending, usWon, us, them, usLossLevelAfter: usLoss, themLossLevelAfter: themLoss, scoreUs, scoreThem });
  }
  const played = rows.length;
  const decided = scoreUs >= ECON.roundsToWin || scoreThem >= ECON.roundsToWin;
  const finished = decided || played >= ECON.maxRounds;
  const nextRound = finished ? null : played + 1;
  const nextIsHalfStart = nextRound === 1 || nextRound === ECON.roundsPerHalf + 1;
  if (nextIsHalfStart) {
    usLoss = ECON.startingLossLevel;
    themLoss = ECON.startingLossLevel;
  }
  return {
    rows, scoreUs, scoreThem, nextRound,
    nextSide: nextRound ? sideForRound(startSide, nextRound) : null,
    nextIsHalfStart,
    usLossLevel: usLoss,
    themLossLevel: themLoss,
    nextIfLoss: lossBonus(usLoss),
    finished,
    result: !finished ? null : scoreUs > scoreThem ? "win" : scoreUs < scoreThem ? "loss" : "draw",
  };
}

/** Money a player holds at the start of the next round: bank + award, capped at mp_maxmoney. */
export function moneyAfter(bank: number, award: number): number {
  const b = Number.isFinite(bank) ? Math.max(0, Math.trunc(bank)) : 0;
  return Math.min(ECON.maxMoney, b + award);
}

/** Endings that can happen, labelled from one side's perspective, for building the round picker. */
export function endingsFor(side: Side): { ending: Ending; won: boolean; label: string }[] {
  if (side === "T") return [
    { ending: "t_elimination", won: true, label: "Win: eliminated all CTs" },
    { ending: "t_bomb", won: true, label: "Win: bomb exploded" },
    { ending: "ct_elimination", won: false, label: "Loss: eliminated, no bomb plant" },
    { ending: "ct_defuse", won: false, label: "Loss: bomb planted but defused" },
    { ending: "ct_time", won: false, label: "Loss: time expired, no plant" },
  ];
  return [
    { ending: "ct_elimination", won: true, label: "Win: eliminated all Terrorists" },
    { ending: "ct_defuse", won: true, label: "Win: bomb defused" },
    { ending: "ct_time", won: true, label: "Win: time expired" },
    { ending: "t_elimination", won: false, label: "Loss: team eliminated" },
    { ending: "t_bomb", won: false, label: "Loss: bomb exploded" },
  ];
}
