import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { localizedPath } from "@/i18n/pages";
import { predictionText } from "@/i18n/predictions";
import { HUB } from "@/lib/predictions/plan";

/** Match coverage and competitive guides share the same localized, crawlable destination. */
export function PredictionLink({ locale = "en", topic }: { locale?: Locale; topic?: string }) {
  if (topic && !/\b(?:esports|match(?:es)?|tournament|major|championship|playoffs?|finals?|teams?|premier|ranks?|ranked|maps?|veto|series|competitive|roster|playoff|vitality|falcons|navi|faze|heroic|standings|qualifiers?|counter-strike|season|pro)\b/i.test(topic)) return null;
  const t = predictionText[locale];
  return <Link href={localizedPath(locale, HUB)} prefetch={false} data-prediction-link=""
    className="group my-6 flex items-center justify-between gap-4 rounded-xl border border-blue-400/40 bg-gradient-to-br from-blue-400/10 to-transparent p-5 hover:border-blue-300 focus-visible:outline-2 focus-visible:outline-blue-300">
    <div className="min-w-0 max-w-2xl">
      <span className="eyebrow" dir="ltr">CS2 × GuessFC</span>
      <strong className="mt-2 block text-lg leading-snug text-silver group-hover:text-blue-2">{t.title}</strong>
      <span className="mt-2 block text-sm leading-6 text-mute">{t.intro}</span>
    </div>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6 shrink-0 text-blue-2 rtl:rotate-180"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
  </Link>;
}
