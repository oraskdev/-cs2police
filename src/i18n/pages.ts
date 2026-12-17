/**
 * Which pages exist in other languages. Client-safe (used by the language switcher and header links).
 * A page is identified by its English path; the localized URL is /{locale}{path} (home: /{locale}).
 */
import workshopSlugs from "@/tools/workshop/slugs.json";
import newsSlugs from "./news-paths.json";
import { DEPARTMENT_SLUGS } from "@/tools/types";
import { DEFAULT_LOCALE, PREFIXED_LOCALES, localeFromPath, stripLocale, type Locale } from "./config";

/** Tool pages with a localized UI (their interface is mostly labels, so a translation is complete and useful). */
export const LOCALIZED_TOOLS = ["cs2-skin-viewer", "steam-profile-checker", "vac-ban-checker", "cs2-sensitivity-converter", "edpi-calculator", "cs2-crosshair-generator", "steamid-converter", "steamid-finder", "cs2-console-commands", ...workshopSlugs] as const;
export type LocalizedTool = (typeof LOCALIZED_TOOLS)[number];

export const LOCALIZED_GUIDES = ["how-to-report-a-cheater-in-cs2", "vac-ban-vs-game-ban", "cs2-ranks-explained", "cs2-sub-tick-explained", "change-mouse-dpi-keep-cs2-sensitivity", "steam-profile-url-vs-trade-link", "csgo-inventory-worth"] as const;

/** English paths of every localized page, in admin display order. */
export const LOCALIZED_PATHS: string[] = [
  "/",
  "/report-now",
  "/giveaway",
  "/cs2-predictions",
  "/skins",
  "/stickers",
  "/news",
  ...newsSlugs.map((slug) => `/news/${slug}`),
  ...LOCALIZED_TOOLS.map((s) => `/${s}`),
  "/tools",
  ...DEPARTMENT_SLUGS.map((d) => `/tools/${d}`),
  ...LOCALIZED_GUIDES.map((g) => `/guides/${g}`),
];

const SET = new Set(LOCALIZED_PATHS);

export function isLocalizedPath(enPath: string): boolean {
  return SET.has(enPath);
}

/** Public URL path of an English page in a locale (no check that it exists). */
export function localizedPath(locale: Locale, enPath: string): string {
  if (locale === DEFAULT_LOCALE) return enPath;
  return enPath === "/" ? `/${locale}` : `/${locale}${enPath}`;
}

// Catalogue identifiers are Steam market slugs. Account pages beneath /skins have their own routes.
function catalogHubFor(path: string): string | null {
  const match = /^\/(skins|stickers)\/[a-z0-9-]+$/.exec(path);
  return match && path !== "/skins/portfolio" ? `/${match[1]}` : null;
}

/** Link target inside a localized page: stays in the locale when that page is translated, otherwise English. */
export function localHref(locale: Locale, href: string, available?: readonly string[]): string {
  if (locale === DEFAULT_LOCALE || !href.startsWith("/")) return href;
  const [path, rest = ""] = href.split(/(?=[?#])/);
  const hub = catalogHubFor(path);
  return (available ? available.includes(path) || (!!hub && available.includes(hub)) : isLocalizedPath(path) || !!hub) ? localizedPath(locale, path) + rest : href;
}

/**
 * Language switcher target: the same page in the other language when it is translated, otherwise that locale's
 * home page (English: the English page, which always exists because every localized page is a translation).
 */
export function switchHref(currentPath: string, target: Locale, available?: Partial<Record<Locale, readonly string[]>>): string {
  const path = currentPath.split(/[?#]/)[0] || "/";
  const enPath = stripLocale(path);
  if (target === DEFAULT_LOCALE) return localeFromPath(path) === DEFAULT_LOCALE ? path : enPath;
  const hub = catalogHubFor(enPath);
  const has = available ? (available[target] ?? []).includes(hub ?? enPath) : isLocalizedPath(hub ?? enPath);
  return has ? localizedPath(target, enPath) : localizedPath(target, "/");
}

/** Every (locale, English path) pair that has a localized route. */
export function allLocalizedRoutes(): { locale: Exclude<Locale, "en">; path: string }[] {
  return PREFIXED_LOCALES.flatMap((locale) => LOCALIZED_PATHS.map((path) => ({ locale, path })));
}
