import { predictionText } from "./predictions";
/**
 * Translation completeness checks (spec section 30), shared by scripts/i18n-check.ts (CI) and the unit tests.
 * Node-only: reads the source tree. Not imported by the application.
 */
import fs from "node:fs";
import path from "node:path";
import { PREFIXED_LOCALES } from "./config";
import { LOCALIZED_PATHS } from "./pages";
import { englishSource } from "./sources";
import { overlay, staleKeys } from "./overlay";
import review from "./review.json";
import { dynamicKeys } from "./dynamic-keys";

const ROOT = path.resolve(__dirname, "..", "..");
const MSG_DIR = path.join(ROOT, "src/i18n/messages");
const CONTENT_DIR = path.join(ROOT, "src/i18n/content");

export type Messages = Record<string, string>;

export function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export function readMessages(locale: string): Messages {
  return readJson<Messages>(path.join(MSG_DIR, `${locale}.json`));
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Every static t(<key>, <English>) call in src/: key → English text (JS string escapes decoded). */
export function staticCalls(): Map<string, { english: string; file: string }[]> {
  const re = /\bt\(\s*"([^"]+)"\s*,\s*"((?:[^"\\]|\\.)*)"/g;
  const out = new Map<string, { english: string; file: string }[]>();
  for (const file of walk(path.join(ROOT, "src"))) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(re)) {
      const english = JSON.parse(`"${m[2]}"`) as string;
      const list = out.get(m[1]) ?? [];
      list.push({ english, file: path.relative(ROOT, file) });
      out.set(m[1], list);
    }
  }
  return out;
}

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

/** All problems; an empty list means complete. */
export function checkTranslations(): string[] {
  const problems: string[] = [];
  const en = readMessages("en");
  // 1. Call sites agree with en.json (one English text per key).
  for (const [key, uses] of staticCalls()) {
    const texts = [...new Set(uses.map((u) => u.english))];
    if (texts.length > 1) problems.push(`key "${key}" has different English texts: ${uses.map((u) => `${u.file}: ${JSON.stringify(u.english)}`).join(" | ")}`);
    if (!(key in en)) problems.push(`en.json is missing "${key}" (used in ${uses[0].file})`);
    else if (en[key] !== texts[0]) problems.push(`en.json "${key}" differs from the call site in ${uses[0].file}`);
  }
  for (const [key, english] of Object.entries(dynamicKeys())) {
    if (!(key in en)) problems.push(`en.json is missing dynamic key "${key}"`);
    else if (en[key] !== english) problems.push(`en.json dynamic key "${key}" differs from its source text`);
  }
  // 2. Every locale has every key, no extras, same placeholders, nothing empty.
  for (const l of PREFIXED_LOCALES) {
    const m = readMessages(l);
    for (const k of Object.keys(en)) {
      if (typeof m[k] !== "string" || !m[k].trim()) problems.push(`${l}.json is missing "${k}"`);
      else if (vars(m[k]) !== vars(en[k])) problems.push(`${l}.json "${k}" placeholders {${vars(m[k])}} differ from English {${vars(en[k])}}`);
    }
    for (const k of Object.keys(m)) if (!(k in en)) problems.push(`${l}.json has unknown key "${k}"`);
  }
  // 3. Page content: every translated page is complete, with no stale keys; placeholders kept.
  for (const l of PREFIXED_LOCALES) {
    const content = readJson<Record<string, unknown>>(path.join(CONTENT_DIR, `${l}.json`));
    content["/cs2-predictions"] = predictionText[l];
    for (const [p, tr] of Object.entries(content)) {
      if (!LOCALIZED_PATHS.includes(p)) { problems.push(`content/${l}.json has an unknown page "${p}"`); continue; }
      const src = englishSource(p);
      const { coverage } = overlay(src, tr);
      if (coverage.missing.length) problems.push(`content/${l}.json "${p}" is missing: ${coverage.missing.join(", ")}`);
      const stale = staleKeys(src, tr);
      if (stale.length) problems.push(`content/${l}.json "${p}" has keys not in the English source: ${stale.join(", ")}`);
    }
  }
  // 4. Manifest only uses known locales, pages and statuses.
  for (const [l, pages] of Object.entries(review as Record<string, unknown>)) {
    if (l.startsWith("_")) continue;
    if (!(PREFIXED_LOCALES as readonly string[]).includes(l)) { problems.push(`review.json has unknown locale "${l}"`); continue; }
    for (const [p, s] of Object.entries(pages as Record<string, string>)) {
      if (!LOCALIZED_PATHS.includes(p)) problems.push(`review.json ${l} has unknown page "${p}"`);
      if (s !== "machine" && s !== "reviewed") problems.push(`review.json ${l} "${p}" has invalid status "${s}"`);
    }
  }
  return problems;
}

/** Page coverage per locale for reporting: translated pages / localized pages. */
export function coverageReport(): Record<string, { pages: number; total: number }> {
  const out: Record<string, { pages: number; total: number }> = {};
  for (const l of PREFIXED_LOCALES) {
    const content = readJson<Record<string, unknown>>(path.join(CONTENT_DIR, `${l}.json`));
    content["/cs2-predictions"] = predictionText[l];
    out[l] = { pages: LOCALIZED_PATHS.filter((p) => content[p] != null).length, total: LOCALIZED_PATHS.length };
  }
  return out;
}
