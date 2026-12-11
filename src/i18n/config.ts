/**
 * Locale configuration (spec section 30). Client-safe: no server imports.
 * English is the default and keeps its unprefixed URLs; every other locale lives under /{locale}/….
 */
export const LOCALES = ["en", "es", "pt", "ru", "de", "fr", "tr", "pl", "uk", "zh", "he", "ar", "bg", "fi", "el", "sv", "it", "nl", "cs", "ro", "da", "hu"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export type PrefixedLocale = Exclude<Locale, "en">;
/** Locales with a URL prefix (everything but English). */
export const PREFIXED_LOCALES = LOCALES.filter((l): l is PrefixedLocale => l !== DEFAULT_LOCALE);

/** Cookie that remembers an explicit choice made with the language switcher (never set automatically). */
export const LOCALE_COOKIE = "cs2p_locale";

type Info = {
  /** Name of the language in that language (used by the switcher). */
  native: string;
  /** English name (admin pages). */
  english: string;
  /** <html lang> value (BCP 47). */
  htmlLang: string;
  /** hreflang value. */
  hreflang: string;
  /** Open Graph og:locale. */
  og: string;
  dir: "ltr" | "rtl";
  /** "Skip to content" link text: rendered by the root layout, outside any message provider. */
  skip: string;
};

export const LOCALE_INFO: Record<Locale, Info> = {
  bg: { native: "Български", english: "Bulgarian", htmlLang: "bg", hreflang: "bg", og: "bg_BG", dir: "ltr", skip: "Към съдържанието" },
  fi: { native: "Suomi", english: "Finnish", htmlLang: "fi", hreflang: "fi", og: "fi_FI", dir: "ltr", skip: "Siirry sisältöön" },
  el: { native: "Ελληνικά", english: "Greek", htmlLang: "el", hreflang: "el", og: "el_GR", dir: "ltr", skip: "Μετάβαση στο περιεχόμενο" },
  sv: { native: "Svenska", english: "Swedish", htmlLang: "sv", hreflang: "sv", og: "sv_SE", dir: "ltr", skip: "Hoppa till innehållet" },
  it: { native: "Italiano", english: "Italian", htmlLang: "it", hreflang: "it", og: "it_IT", dir: "ltr", skip: "Vai al contenuto" },
  nl: { native: "Nederlands", english: "Dutch", htmlLang: "nl", hreflang: "nl", og: "nl_NL", dir: "ltr", skip: "Ga naar de inhoud" },
  cs: { native: "Čeština", english: "Czech", htmlLang: "cs", hreflang: "cs", og: "cs_CZ", dir: "ltr", skip: "Přejít na obsah" },
  da: { native: "Dansk", english: "Danish", htmlLang: "da", hreflang: "da", og: "da_DK", dir: "ltr", skip: "Gå til indholdet" },
  hu: { native: "Magyar", english: "Hungarian", htmlLang: "hu", hreflang: "hu", og: "hu_HU", dir: "ltr", skip: "Ugrás a tartalomhoz" },
  ro: { native: "Română", english: "Romanian", htmlLang: "ro", hreflang: "ro", og: "ro_RO", dir: "ltr", skip: "Sari la conținut" },
  en: { native: "English", english: "English", htmlLang: "en", hreflang: "en", og: "en_US", dir: "ltr", skip: "Skip to content" },
  es: { native: "Español", english: "Spanish", htmlLang: "es", hreflang: "es", og: "es_ES", dir: "ltr", skip: "Saltar al contenido" },
  pt: { native: "Português (Brasil)", english: "Portuguese (Brazil)", htmlLang: "pt-BR", hreflang: "pt", og: "pt_BR", dir: "ltr", skip: "Pular para o conteúdo" },
  ru: { native: "Русский", english: "Russian", htmlLang: "ru", hreflang: "ru", og: "ru_RU", dir: "ltr", skip: "Перейти к содержанию" },
  de: { native: "Deutsch", english: "German", htmlLang: "de", hreflang: "de", og: "de_DE", dir: "ltr", skip: "Zum Inhalt springen" },
  fr: { native: "Français", english: "French", htmlLang: "fr", hreflang: "fr", og: "fr_FR", dir: "ltr", skip: "Aller au contenu" },
  tr: { native: "Türkçe", english: "Turkish", htmlLang: "tr", hreflang: "tr", og: "tr_TR", dir: "ltr", skip: "İçeriğe geç" },
  pl: { native: "Polski", english: "Polish", htmlLang: "pl", hreflang: "pl", og: "pl_PL", dir: "ltr", skip: "Przejdź do treści" },
  uk: { native: "Українська", english: "Ukrainian", htmlLang: "uk", hreflang: "uk", og: "uk_UA", dir: "ltr", skip: "Перейти до вмісту" },
  zh: { native: "简体中文", english: "Chinese (Simplified)", htmlLang: "zh-Hans", hreflang: "zh-Hans", og: "zh_CN", dir: "ltr", skip: "跳到主要内容" },
  he: { native: "עברית", english: "Hebrew", htmlLang: "he", hreflang: "he", og: "he_IL", dir: "rtl", skip: "דילוג לתוכן" },
  ar: { native: "العربية", english: "Arabic", htmlLang: "ar", hreflang: "ar", og: "ar_AR", dir: "rtl", skip: "انتقل إلى المحتوى" },
};

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function isPrefixedLocale(v: unknown): v is PrefixedLocale {
  return isLocale(v) && v !== DEFAULT_LOCALE;
}

const PREFIX_RE = new RegExp(`^/(?:intl/)?(${PREFIXED_LOCALES.join("|")})(?=/|$)`);

/**
 * Locale of a pathname. Accepts the public form (/es/…) and the internal rewrite target (/intl/es/…), because
 * static generation renders the internal path while the browser sees the public one.
 */
export function localeFromPath(path: string | null | undefined): Locale {
  const m = PREFIX_RE.exec(path ?? "/");
  return (m?.[1] as Locale | undefined) ?? DEFAULT_LOCALE;
}

/** The English path behind any (public or internal) localized path: /es/report-now → /report-now, /es → /. */
export function stripLocale(path: string): string {
  const rest = (path || "/").replace(PREFIX_RE, "");
  return rest === "" ? "/" : rest;
}

export function dirOf(l: Locale): "ltr" | "rtl" {
  return LOCALE_INFO[l].dir;
}
