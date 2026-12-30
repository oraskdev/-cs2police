/**
 * Metadata for localized pages and the hreflang cluster shared with their English originals (spec section 30).
 *
 * Rules:
 * - Reviewed translation: indexable, self-referencing canonical, full reciprocal hreflang cluster (English, every
 *   reviewed locale, x-default → English), localized title/description and og:locale.
 * - Pending or held translation: rendered for people, but noindex,follow, no hreflang, not in any sitemap.
 * - English pages keep their canonical; their hreflang list gains only the reviewed locales.
 */
import type { Metadata } from "next";
import { abs, pageMeta } from "./seo";
import { LOCALE_INFO, type Locale, type PrefixedLocale } from "@/i18n/config";
import { localizedPath } from "@/i18n/pages";
import { reviewStatus, reviewedLocales } from "./i18n-review";
import { GOOGLE_SECTIONS, newsForGoogle, withoutGoogle } from "./google-focus";

/** hreflang → absolute URL for an English page and its reviewed translations. Pure: unit-tested. */
export function hreflangCluster(path: string, reviewed: readonly PrefixedLocale[]): Record<string, string> {
  const en = abs(path);
  const out: Record<string, string> = { en };
  for (const l of reviewed) out[LOCALE_INFO[l].hreflang] = abs(localizedPath(l, path));
  out["x-default"] = en;
  return out;
}

type LocalizedSeo = { locale: PrefixedLocale; path: string; title: string; description: string; ogTitle?: string; absoluteTitle?: boolean; type?: "website" | "article" };

/** Pure builder (status passed in) so the reviewed/machine behaviour is testable without a database. */
export function buildLocalizedMeta(p: LocalizedSeo, reviewed: readonly PrefixedLocale[]): Metadata {
  const isReviewed = reviewed.includes(p.locale);
  const localPath = localizedPath(p.locale, p.path);
  const base = pageMeta({ title: p.title, description: p.description, path: localPath, ogTitle: p.ogTitle, absoluteTitle: p.absoluteTitle, type: p.type });
  const url = abs(localPath);
  return {
    ...base,
    alternates: isReviewed ? { canonical: url, languages: hreflangCluster(p.path, reviewed) } : { canonical: url },
    robots: isReviewed ? base.robots : { index: false, follow: true },
    openGraph: {
      ...base.openGraph,
      locale: LOCALE_INFO[p.locale].og,
      ...(isReviewed ? { alternateLocale: ["en", ...reviewed.filter((l) => l !== p.locale)].map((l) => LOCALE_INFO[l as Locale].og) } : {}),
    },
  };
}

export async function localizedMeta(p: LocalizedSeo): Promise<Metadata> {
  const status = await reviewStatus(p.locale, p.path);
  const reviewed = status === "reviewed" ? await reviewedLocales(p.path) : [];
  const meta = buildLocalizedMeta(p, reviewed);
  // hreflang must never point Google at pages it is asked not to index.
  return GOOGLE_SECTIONS.translations || !reviewed.length ? meta : { ...withoutGoogle(meta), alternates: { canonical: meta.alternates?.canonical } };
}

/** English page metadata plus the reviewed translations in its hreflang list. Unchanged while none are reviewed. */
export function withAlternatesSync(meta: Metadata, path: string, reviewed: readonly PrefixedLocale[]): Metadata {
  if (!reviewed.length || meta.robots && typeof meta.robots === "object" && meta.robots.index === false) return meta;
  return { ...meta, alternates: { ...meta.alternates, languages: hreflangCluster(path, reviewed) } };
}

export async function withAlternates(meta: Metadata, path: string): Promise<Metadata> {
  const kept = !path.startsWith("/news/") || await newsForGoogle(path.slice(6)) ? meta : withoutGoogle(meta);
  return GOOGLE_SECTIONS.translations ? withAlternatesSync(kept, path, await reviewedLocales(path)) : kept;
}

/** schema.org inLanguage value for a locale. */
export function inLanguage(l: Locale): string {
  return LOCALE_INFO[l].htmlLang;
}
