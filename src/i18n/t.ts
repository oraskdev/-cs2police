/**
 * The translation helper shared by server and client code.
 *
 * Every call site carries its English text, e.g. t(key, "Report"). English pages use no dictionary at all, so
 * their output is byte-identical to the original strings. Other locales look the key up in
 * src/i18n/messages/<locale>.json and fall back to the English text. `npm run i18n:check` keeps en.json in step
 * with the call sites and fails if any locale is missing a key.
 */
export type Messages = Record<string, string>;
export type Vars = Record<string, string | number>;
export type T = (key: string, english: string, vars?: Vars) => string;

export function interpolate(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function makeT(messages: Messages | null | undefined): T {
  return (key, english, vars) => interpolate(messages?.[key] ?? english, vars);
}
