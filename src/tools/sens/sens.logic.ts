/**
 * Mouse sensitivity maths for the sens tool group. Pure functions, no DOM.
 *
 * Model: every game turns the view a fixed number of degrees per mouse count at hipfire.
 * For most games that is linear: degrees/count = yaw × in-game sensitivity.
 * Matching two games means matching degrees/count, which (at the same DPI) is the same as
 * matching the physical distance for a 360° turn. FOV and ADS/scope multipliers are not part of it.
 */

/** CS2 / CS:GO default m_yaw: degrees turned per mouse count at sensitivity 1. */
export const CS2_YAW = 0.022;
export const CM_PER_INCH = 2.54;

export type GameId = "cs2" | "valorant" | "fortnite" | "pubg" | "overwatch" | "apex";

export type GameDef = {
  id: GameId;
  name: string;
  /** Name of the in-game setting the number is read from. */
  setting: string;
  /** linear: deg/count = yaw × sens. pubg: deg/count = PUBG_BASE_DEG × 10^(sens/50). */
  scale: "linear" | "pubg";
  /** Degrees per count at sensitivity 1 (linear games only). */
  yaw: number;
  /** Sensible example value for the input. */
  example: number;
  min: number;
  max: number;
  /** Decimal places the game's own menu accepts (used for rounding advice). */
  decimals: number;
  unit?: string;
};

/**
 * PUBG: the 1–100 slider is exponential — the turn rate grows tenfold every 50 steps.
 * Degrees per count = (1/225) × 10^(slider/50); slider 50 → 0.04444°/count (= CS2 sensitivity 2.0202).
 */
export const PUBG_BASE_DEG = 1 / 225;

export const GAMES: Record<GameId, GameDef> = {
  cs2: { id: "cs2", name: "CS2 / CS:GO", setting: "sensitivity", scale: "linear", yaw: CS2_YAW, example: 1.5, min: 0.01, max: 100, decimals: 3 },
  valorant: { id: "valorant", name: "Valorant", setting: "Sensitivity: Aim", scale: "linear", yaw: 0.07, example: 0.4, min: 0.001, max: 10, decimals: 3 },
  fortnite: { id: "fortnite", name: "Fortnite", setting: "X-Axis Sensitivity", scale: "linear", yaw: 0.005555, example: 6, min: 0.1, max: 100, decimals: 1, unit: "%" },
  pubg: { id: "pubg", name: "PUBG: Battlegrounds", setting: "General Sensitivity", scale: "pubg", yaw: NaN, example: 40, min: 1, max: 100, decimals: 0 },
  overwatch: { id: "overwatch", name: "Overwatch 2", setting: "Sensitivity", scale: "linear", yaw: 0.0066, example: 5, min: 0.01, max: 100, decimals: 2 },
  apex: { id: "apex", name: "Apex Legends", setting: "Mouse Sensitivity", scale: "linear", yaw: 0.022, example: 1.5, min: 0.1, max: 20, decimals: 1 },
};

export const SOURCE_GAMES: GameId[] = ["valorant", "fortnite", "pubg", "overwatch", "apex", "cs2"];

/** A usable positive, finite number. */
export function isPos(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

/** Round to `dp` decimals without floating-point tails (1.005 → 1.01). */
export function round(n: number, dp: number): number {
  if (!Number.isFinite(n)) return NaN;
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Fixed-decimal string with trailing zeros removed: 1.50 → "1.5", 2.00 → "2". */
export function fmt(n: number, dp = 3): string {
  if (!Number.isFinite(n)) return "–";
  return String(round(n, dp));
}

/** Degrees turned per mouse count at hipfire. null for invalid or out-of-model input. */
export function degPerCount(game: GameId, sens: number): number | null {
  const g = GAMES[game];
  if (!g || !isPos(sens)) return null;
  if (g.scale === "pubg") {
    if (sens > 100) return null;
    return PUBG_BASE_DEG * 10 ** (sens / 50);
  }
  return g.yaw * sens;
}

/** In-game sensitivity that produces the given degrees per count. */
export function sensFromDegPerCount(game: GameId, deg: number): number | null {
  const g = GAMES[game];
  if (!g || !isPos(deg)) return null;
  if (g.scale === "pubg") return 50 * Math.log10(deg / PUBG_BASE_DEG);
  return deg / g.yaw;
}

/** Convert a sensitivity between two games at the same DPI (matches 360° distance at hipfire). */
export function convertSens(from: GameId, to: GameId, sens: number): number | null {
  const deg = degPerCount(from, sens);
  if (deg === null) return null;
  const out = sensFromDegPerCount(to, deg);
  return out !== null && Number.isFinite(out) ? out : null;
}

export const toCs2 = (from: GameId, sens: number) => convertSens(from, "cs2", sens);
export const fromCs2 = (to: GameId, cs2Sens: number) => convertSens("cs2", to, cs2Sens);

/** Multiplier m such that CS2 sens = game sens × m (linear games only). */
export function cs2Multiplier(game: GameId): number | null {
  const g = GAMES[game];
  return g && g.scale === "linear" ? g.yaw / CS2_YAW : null;
}

/** eDPI = DPI × sensitivity. */
export function edpi(dpi: number, sens: number): number | null {
  return isPos(dpi) && isPos(sens) ? dpi * sens : null;
}

/** Inches of mouse travel for one full 360° turn. */
export function inPer360(dpi: number, degreesPerCount: number): number | null {
  return isPos(dpi) && isPos(degreesPerCount) ? 360 / (dpi * degreesPerCount) : null;
}

/** cm/360 for a CS2 sensitivity (m_yaw 0.022 unless overridden). */
export function cm360(dpi: number, sens: number, yaw: number = CS2_YAW): number | null {
  if (!isPos(sens) || !isPos(yaw)) return null;
  const inches = inPer360(dpi, yaw * sens);
  return inches === null ? null : inches * CM_PER_INCH;
}

export function in360(dpi: number, sens: number, yaw: number = CS2_YAW): number | null {
  const cm = cm360(dpi, sens, yaw);
  return cm === null ? null : cm / CM_PER_INCH;
}

/** cm/360 for any supported game. */
export function gameCm360(game: GameId, dpi: number, sens: number): number | null {
  const deg = degPerCount(game, sens);
  if (deg === null) return null;
  const inches = inPer360(dpi, deg);
  return inches === null ? null : inches * CM_PER_INCH;
}

/** CS2 sensitivity that gives a target cm/360 at a DPI. */
export function sensFromCm360(dpi: number, cm: number, yaw: number = CS2_YAW): number | null {
  if (!isPos(dpi) || !isPos(cm) || !isPos(yaw)) return null;
  return (360 * CM_PER_INCH) / (dpi * yaw * cm);
}

/** Keep the same eDPI / cm/360 when the mouse DPI changes (linear-scale games). */
export function convertDpi(oldDpi: number, oldSens: number, newDpi: number): number | null {
  if (!isPos(oldDpi) || !isPos(oldSens) || !isPos(newDpi)) return null;
  return (oldSens * oldDpi) / newDpi;
}

/** Degrees turned per centimetre of mouse travel. */
export function degPerCm(dpi: number, sens: number, yaw: number = CS2_YAW): number | null {
  const cm = cm360(dpi, sens, yaw);
  return cm === null ? null : 360 / cm;
}

export type SpeedBand = "very-low" | "low" | "medium" | "high" | "very-high";

/**
 * Descriptive bands by physical distance only. These are plain geometric descriptions
 * (how much desk a 180° turn needs), not statistics about any group of players.
 */
export function speedBand(cmPer360: number): SpeedBand | null {
  if (!isPos(cmPer360)) return null;
  if (cmPer360 >= 70) return "very-low";
  if (cmPer360 >= 45) return "low";
  if (cmPer360 >= 30) return "medium";
  if (cmPer360 >= 20) return "high";
  return "very-high";
}

export const BAND_TEXT: Record<SpeedBand, { label: string; note: string }> = {
  "very-low": { label: "Very low", note: "70 cm or more per full turn. A 180° flick needs 35 cm+ of travel, so this is arm aiming on a large mousepad." },
  low: { label: "Low", note: "45–70 cm per full turn. A 180° turn takes roughly 22–35 cm; mostly arm movement with the wrist for fine corrections." },
  medium: { label: "Medium", note: "30–45 cm per full turn. A 180° turn takes 15–22 cm; a mix of forearm and wrist that fits a medium mousepad." },
  high: { label: "High", note: "20–30 cm per full turn. A 180° turn takes 10–15 cm; mostly wrist movement, workable on a small pad." },
  "very-high": { label: "Very high", note: "Under 20 cm per full turn. A 180° turn takes less than 10 cm; wrist and fingertip movement, small errors in hand position move the crosshair a long way." },
};

/** Console command string for a CS2 sensitivity. */
export function sensCommand(sens: number, dp = 3): string {
  return `sensitivity ${fmt(sens, dp)}`;
}

/** Round a result to what a game's menu accepts and report the cm/360 drift that rounding causes. */
export function roundForGame(game: GameId, sens: number, dpi: number): { value: number; cm: number | null; driftPct: number | null } | null {
  const g = GAMES[game];
  if (!g || !isPos(sens)) return null;
  let value = round(sens, g.decimals);
  if (value < g.min) value = g.min;
  if (value > g.max) value = g.max;
  const exact = gameCm360(game, dpi, sens);
  const cm = gameCm360(game, dpi, value);
  const driftPct = exact !== null && cm !== null ? ((cm - exact) / exact) * 100 : null;
  return { value, cm, driftPct };
}
