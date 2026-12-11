import { formulas } from "./formulas";

export type WorkshopField = {
  label: string;
  initial: number;
  min: number;
  max?: number;
  integer?: boolean;
};

export function calculate(slug: string, fields: readonly WorkshopField[], entries: readonly string[]) {
  if (entries.length !== fields.length || !Object.hasOwn(formulas, slug)) return null;
  const values = entries.map((entry) => entry.trim() === "" ? NaN : Number(entry));
  if (fields.some((f, i) => !Number.isFinite(values[i]) || values[i] < f.min ||
    values[i] > (f.max ?? Number.MAX_SAFE_INTEGER) || (f.integer && !Number.isInteger(values[i])))) return null;
  const value = formulas[slug](...values);
  return typeof value === "string" || Number.isFinite(value) ? value : null;
}
