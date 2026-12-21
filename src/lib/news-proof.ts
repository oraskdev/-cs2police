import { z } from "zod";
import type { PrefixedLocale } from "@/i18n/config";
import type { StoryText } from "./news-translations";

export const reviewAnswer = z.object({
  decision: z.enum(["approve", "hold"]),
  changes: z.array(z.object({ unit: z.number().int().nonnegative(), replacement: z.string().trim().min(1) })),
}).strict();

export function units(s: StoryText) {
  return [s.title, s.description, ...s.body.trim().split(/\n\s*\n/)];
}

const scripts: Partial<Record<PrefixedLocale, RegExp>> = {
  ar: /\p{Script=Arabic}/u, he: /\p{Script=Hebrew}/u, zh: /\p{Script=Han}/u,
  el: /\p{Script=Greek}/u, ru: /\p{Script=Cyrillic}/u, uk: /\p{Script=Cyrillic}/u, bg: /\p{Script=Cyrillic}/u,
};

function amounts(s: string) {
  const clean = s.normalize("NFKC").replace(/(\d)[., ](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(?=\d)/g, "$1.");
  return (clean.match(/\d+:\d+|\d+[–-]\d+|\d+(?:\.\d+)?|[$€£%]/g) ?? []).map(x => x.replace("–", "-")).sort().join("|");
}
// Chinese normally renders "May 18" as "5 月 18 日". Bind both values to
// the same English date before comparing the remaining digits (e.g. settings).
const months = "January February March April May June July August September October November December".split(" ");
function normalizeChineseDates(en: string, text: string) {
  let remaining = en;
  return text.replace(/(?<!\d)(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, (raw, m, d) => {
    const month = months[Number(m) - 1];
    if (!month) return raw;
    const date = new RegExp("\\b" + month + "\\s+" + Number(d) + "\\b");
    if (!date.test(remaining)) throw new Error("date mismatch");
    remaining = remaining.replace(date, "");
    return month + " " + Number(d);
  });
}
function literals(s: string) {
  return (s.match(/https?:\/\/[^\s)]+|`[^`\n]+`|\]\([^)]+\)/g) ?? []).sort().join("|");
}

// The model can replace prose in an existing unit only. Check the final text, including
// unchanged units, against the English original before issuing a search approval.
export function checkedCopy(source: StoryText, draft: StoryText, locale: PrefixedLocale, answer: unknown): StoryText {
  const result = reviewAnswer.parse(answer);
  if (result.decision !== "approve") throw new Error("editor hold");
  const original = units(source);
  const copy = units(draft);
  if (copy.length !== original.length) throw new Error("paragraph count");
  const seen = new Set<number>();
  for (const { unit, replacement } of result.changes) {
    if (unit >= copy.length || seen.has(unit)) throw new Error("invalid unit");
    seen.add(unit);
    copy[unit] = replacement;
  }
  for (const [i, text] of copy.entries()) {
    const en = original[i];
    const fail = (why: string) => { throw new Error(why + " unit " + i); };
    if (!text.trim() || /[<>\r\n]|@P\d+@|\{\{|!\[|\]\s*\[|^\s*\d+[.)]\s/.test(text)) fail("markup");
    if (en.match(/^#+ /)?.[0] !== text.match(/^#+ /)?.[0] || literals(en) !== literals(text)) fail("links or formatting");
    if (amounts(en) !== amounts(locale === "zh" ? normalizeChineseDates(en, text) : text)) fail("numbers");
    if ((i < 2 || en.length > 75) && (en.trim() === text.trim() || text.length < en.length * 0.16)) fail("fallback");
    if (text.length > en.length * 4 + 90) fail("length");
    for (const name of en.match(/\b(?:BC\.Game|s1mple|9z|Yungher|FlyQuest|TYLOO|HLTV|MIBR|DENDELE|M80|ZOWIE|FURIA|eXTREMESLAND|CET|UTC)\b/g) ?? []) {
      if (!text.includes(name)) fail("proper name " + name);
    }
  }
  const [title, description, ...body] = copy;
  const translated = body.join("\n\n");
  if (scripts[locale] && !scripts[locale].test(translated)) throw new Error("incorrect script");
  return { title, description, body: translated };
}
