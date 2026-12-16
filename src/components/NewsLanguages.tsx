import type { Locale } from "@/i18n/config";
import { PREFIXED_LOCALES, LOCALE_INFO } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { dictionaryStory, readyNews, type StoryText } from "@/lib/news-translations";
import { LanguageSwitcher } from "./i18n/LanguageSwitcher";

export async function NewsLanguages({ item, locale = "en" }: {
  item: StoryText & { slug: string; outdatedFlag?: string | null }; locale?: Locale;
}) {
  const path = "/news/" + item.slug;
  const live = new Set((await readyNews(undefined, [item.slug]).catch(() => [])).map(t => t.locale));
  const languages = PREFIXED_LOCALES.filter(l => live.has(l) || dictionaryStory(item, l));
  if (!languages.length) return null;
  const extra = Object.fromEntries(languages.map(l => [l, [path]]));
  return <details className="my-4 text-sm text-blue-2" data-news-languages={languages.join(" ")} data-story={path}>
    <summary className="cursor-pointer py-2">{getT(locale)("lang.label", "Language")} · {LOCALE_INFO[locale].native} ({languages.length + 1})</summary>
    <LanguageSwitcher available={{ common: [], extra }} story={{ path, locale }} />
  </details>;
}
