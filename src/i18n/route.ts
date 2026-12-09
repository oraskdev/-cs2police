/** Helpers for the localized route tree (src/app/intl/[locale]/…). Server-only. */
import { notFound } from "next/navigation";
import { isPrefixedLocale, type PrefixedLocale } from "./config";
import { hasPage } from "./content";

/** The locale of a localized route; 404 unless that locale has a translation of the page. */
export function requirePage(locale: string, path: string): PrefixedLocale {
  if (!isPrefixedLocale(locale) || !hasPage(locale, path)) notFound();
  return locale;
}

/** For generateMetadata: null instead of a 404 (the page itself calls notFound()). */
export function pageLocale(locale: string, path: string): PrefixedLocale | null {
  return isPrefixedLocale(locale) && hasPage(locale, path) ? locale : null;
}
