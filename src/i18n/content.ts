/**
 * Per-page translations: src/i18n/content/<locale>.json maps an English page path to a translation of that page's
 * English source (src/i18n/sources). Server-only (bundles every locale).
 *
 * A localized URL exists only when its locale has an entry for the page; otherwise the route is a 404 and the
 * language switcher sends people to that locale's home page instead.
 */
import es from "./content/es.json";
import pt from "./content/pt.json";
import ru from "./content/ru.json";
import de from "./content/de.json";
import fr from "./content/fr.json";
import tr from "./content/tr.json";
import pl from "./content/pl.json";
import uk from "./content/uk.json";
import zh from "./content/zh.json";
import he from "./content/he.json";
import bg from "./content/bg.json";
import fi from "./content/fi.json";
import el from "./content/el.json";
import sv from "./content/sv.json";
import it from "./content/it.json";
import nl from "./content/nl.json";
import cs from "./content/cs.json";
import da from "./content/da.json";
import hu from "./content/hu.json";
import ro from "./content/ro.json";
import ar from "./content/ar.json";
import { PREFIXED_LOCALES, type Locale, type PrefixedLocale } from "./config";
import { LOCALIZED_PATHS, localHref } from "./pages";
import { departmentSource, englishSource, toolSource } from "./sources";
import { DEPARTMENT_LABEL, type DepartmentSlug, type ToolMeta } from "@/tools/types";
import { overlay, type Coverage } from "./overlay";

type ContentFile = Record<string, unknown>;
export const CONTENT: Record<PrefixedLocale, ContentFile> = { es, pt, ru, de, fr, tr, pl, uk, zh, he, ar, bg, fi, el, sv, it, nl, cs, ro, da, hu };

import { predictionText } from "./predictions";
for (const l of PREFIXED_LOCALES) CONTENT[l]["/cs2-predictions"] = predictionText[l];

export function hasPage(locale: PrefixedLocale, path: string): boolean {
  return LOCALIZED_PATHS.includes(path) && CONTENT[locale]?.[path] != null && englishSource(path) != null;
}

const pathCache = new Map<PrefixedLocale, string[]>();

/** English paths translated in a locale (drives the language switcher and static params). */
export function availablePaths(locale: PrefixedLocale): string[] {
  let paths = pathCache.get(locale);
  if (!paths) {
    paths = LOCALIZED_PATHS.filter((p) => hasPage(locale, p));
    pathCache.set(locale, paths);
  }
  return paths;
}

type Availability = { common: string[]; extra: Record<PrefixedLocale, string[]> };
let cachedAvailability: Availability | undefined;

export function availability(): Availability {
  if (cachedAvailability) return cachedAvailability;
  const counts = new Map<string, number>();
  for (const locale of PREFIXED_LOCALES) {
    for (const path of availablePaths(locale)) counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  const common = LOCALIZED_PATHS.filter((path) => counts.get(path) === PREFIXED_LOCALES.length);
  const shared = new Set(common);
  const extra = Object.fromEntries(PREFIXED_LOCALES.map((locale) =>
    [locale, availablePaths(locale).filter((path) => !shared.has(path))])) as Record<PrefixedLocale, string[]>;
  cachedAvailability = { common, extra };
  return cachedAvailability;
}

/** The page's text in a locale, English where a unit is not translated. */
export function pageContent<T>(locale: PrefixedLocale, path: string, en: T): T {
  return overlay(en, CONTENT[locale]?.[path]).value;
}

export function pageCoverage(locale: PrefixedLocale, path: string): Coverage | null {
  const en = englishSource(path);
  if (en == null || CONTENT[locale]?.[path] == null) return null;
  return overlay(en, CONTENT[locale][path]).coverage;
}

/** Link mapper for a locale: internal links stay in the locale where that page is translated. Identity for English. */
export function linker(locale: Locale): (href: string) => string {
  if (locale === "en") return (href) => href;
  const avail = availablePaths(locale);
  return (href) => localHref(locale, href, avail);
}

/** Department name in a locale (English when that department page is not translated). */
export function deptLabel(locale: Locale, slug: DepartmentSlug): string {
  if (locale === "en") return DEPARTMENT_LABEL[slug];
  const src = departmentSource(slug);
  return src && hasPage(locale, `/tools/${slug}`) ? pageContent(locale, `/tools/${slug}`, src).name : DEPARTMENT_LABEL[slug];
}

type Card = Pick<ToolMeta, "slug" | "name" | "blurb" | "department">;

/** ToolCard props for a locale: translated name/blurb and localized URL where the tool page is translated, else the
 *  English card marked lang="en". */
export function localizedCard(locale: Locale, t: Card): { t: Card; href?: string; lang?: string; deptLabel?: string } {
  if (locale === "en") return { t };
  const path = `/${t.slug}`;
  const label = deptLabel(locale, t.department);
  if (!hasPage(locale, path)) return { t, lang: "en", deptLabel: label };
  const src = toolSource(t.slug);
  const c = src ? pageContent(locale, path, src) : null;
  return { t: { ...t, name: c?.name ?? t.name, blurb: c?.blurb ?? t.blurb }, href: localHref(locale, path, [path]), deptLabel: label };
}
