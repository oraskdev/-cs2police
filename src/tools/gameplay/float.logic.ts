/** Skin wear ("float") helpers and the Trade Up Contract output-float calculation. */

export type Exterior = { id: "FN" | "MW" | "FT" | "WW" | "BS"; name: string; min: number; max: number };

/** Lower bound inclusive, upper bound exclusive (Battle-Scarred includes 1.0). */
export const EXTERIORS: Exterior[] = [
  { id: "FN", name: "Factory New", min: 0, max: 0.07 },
  { id: "MW", name: "Minimal Wear", min: 0.07, max: 0.15 },
  { id: "FT", name: "Field-Tested", min: 0.15, max: 0.38 },
  { id: "WW", name: "Well-Worn", min: 0.38, max: 0.45 },
  { id: "BS", name: "Battle-Scarred", min: 0.45, max: 1 },
];

export function isValidFloat(f: number): boolean {
  return Number.isFinite(f) && f >= 0 && f <= 1;
}

export function exteriorOf(f: number): Exterior | null {
  if (!isValidFloat(f)) return null;
  for (const e of EXTERIORS) if (f < e.max) return e;
  return EXTERIORS[EXTERIORS.length - 1];
}

/** Position of a float inside its exterior band, 0-1 (0 = cleanest end). */
export function positionInExterior(f: number): number | null {
  const e = exteriorOf(f);
  if (!e) return null;
  return (f - e.min) / (e.max - e.min);
}

/** Exteriors a skin can exist in, given its float range. */
export function possibleExteriors(min: number, max: number): Exterior[] {
  if (!isValidRange(min, max)) return [];
  return EXTERIORS.filter((e) => min < e.max && max > e.min);
}

export function isValidRange(min: number, max: number): boolean {
  return isValidFloat(min) && isValidFloat(max) && min < max;
}

export type TradeInput = { float: number; min: number; max: number };

export type TradeUpResult =
  | { ok: false; error: string }
  | {
      ok: true;
      count: number;
      /** Current method: each input measured inside its own range, then averaged (0-1). */
      avgNormalized: number;
      /** Plain average of the raw input floats (the pre-October-2025 method). */
      avgRaw: number;
      output: number;
      outputExterior: Exterior;
      legacyOutput: number;
      legacyExterior: Exterior;
    };

/** How far through its own float range an input sits: (float - min) / (max - min). */
export function normalizeFloat(i: TradeInput): number {
  return (i.float - i.min) / (i.max - i.min);
}

/**
 * Trade Up Contract output float.
 *
 * Current method (in use since the 22 Oct 2025 update, measured by the community; Valve has never
 * published either formula):
 *   output = outMin + mean((float_i - min_i) / (max_i - min_i)) x (outMax - outMin)
 * Legacy method (before that update):
 *   output = outMin + mean(float_i) x (outMax - outMin)
 * The two agree whenever every input skin has the full 0.00-1.00 range.
 */
export function tradeUp(inputs: TradeInput[], outMin: number, outMax: number, expectedCount?: number): TradeUpResult {
  if (inputs.length === 0) return { ok: false, error: "Add at least one input float." };
  if (expectedCount !== undefined && inputs.length !== expectedCount) return { ok: false, error: `This contract needs exactly ${expectedCount} inputs; ${inputs.length} entered.` };
  if (!isValidRange(outMin, outMax)) return { ok: false, error: "The output skin’s float range must have a minimum below its maximum, both between 0 and 1." };
  for (let n = 0; n < inputs.length; n++) {
    const i = inputs[n];
    if (!isValidRange(i.min, i.max)) return { ok: false, error: `Input ${n + 1}: the skin’s float range must have a minimum below its maximum, both between 0 and 1.` };
    if (!isValidFloat(i.float)) return { ok: false, error: `Input ${n + 1}: the float must be between 0 and 1.` };
    if (i.float < i.min || i.float > i.max) return { ok: false, error: `Input ${n + 1}: float ${i.float} is outside that skin’s range ${i.min}–${i.max}.` };
  }
  const avgNormalized = mean(inputs.map(normalizeFloat));
  const avgRaw = mean(inputs.map((i) => i.float));
  const span = outMax - outMin;
  const output = clamp01(outMin + avgNormalized * span);
  const legacyOutput = clamp01(outMin + avgRaw * span);
  return {
    ok: true, count: inputs.length, avgNormalized, avgRaw, output,
    outputExterior: exteriorOf(output)!, legacyOutput, legacyExterior: exteriorOf(legacyOutput)!,
  };
}

/**
 * Highest average (normalised) input that still lands the output below `target` float.
 * Returns null when the output skin cannot reach below the target at all, and 1 when any inputs will do.
 */
export function maxAverageFor(target: number, outMin: number, outMax: number): number | null {
  if (!isValidRange(outMin, outMax) || !isValidFloat(target)) return null;
  if (target <= outMin) return null;
  return Math.min(1, (target - outMin) / (outMax - outMin));
}

export function formatFloat(f: number, digits = 6): string {
  return f.toFixed(digits);
}

function mean(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
