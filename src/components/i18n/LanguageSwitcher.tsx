"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LOCALES, LOCALE_COOKIE, LOCALE_INFO, isLocale, localeFromPath, stripLocale, type Locale } from "@/i18n/config";
import { localizedPath, switchHref } from "@/i18n/pages";
import { useT } from "@/i18n/client";

function remember(l: Locale) {
  // An explicit choice only: one year, whole site, readable by the suggestion banner. Never used to redirect.
  document.cookie = `${LOCALE_COOKIE}=${l}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function readCookie(): string | null {
  const m = new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`).exec(document.cookie);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Plain list of links (crawlable, works without JavaScript). Each link keeps the current page when it is
 * translated, otherwise it opens that language's home page. Choosing a language is remembered in a cookie.
 */
type Available = { common: readonly string[]; extra: Partial<Record<Locale, readonly string[]>> };

function targetHref(path: string, locale: Locale, available: Available) {
  // The explicit per-locale list also handles catalogue detail pages via switchHref.
  return switchHref(path, locale, { [locale]: available.common.concat(available.extra[locale] ?? []) });
}

// The shared footer survives client navigation. Read only the active story's
// server-rendered list, without shipping an ever-growing archive to every page.
function subscribeStory(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.getElementById("main") ?? document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
function readStory() {
  const el = document.querySelector<HTMLElement>("[data-news-languages]");
  return el ? el.dataset.story + " " + el.dataset.newsLanguages : "";
}
const empty = () => "";
const idle = () => empty;
function useStory(path: string) {
  const en = stripLocale(path);
  const enabled = en.startsWith("/news/");
  const value = useSyncExternalStore(enabled ? subscribeStory : idle, enabled ? readStory : empty, empty);
  return value.startsWith(en + " ") ? value.split(" ").slice(1) : [];
}

export function LanguageSwitcher({ available, story }: { available: Available; story?: { path: string; locale: Locale } }) {
  const currentPath = usePathname() || "/";
  const path = story?.path ?? currentPath;
  const current = story?.locale ?? localeFromPath(path);
  const active = useStory(story ? "/" : currentPath);
  const t = useT();
  return (
    <nav aria-label={t("lang.switcher", "Language")} className="flex flex-wrap items-center gap-x-1 gap-y-1">
      <span className="me-1 inline-flex items-center gap-1.5 text-dim">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></svg>
        {t("lang.label", "Language")}:
      </span>
      <ul className="flex flex-wrap gap-x-1 gap-y-1">
        {LOCALES.map((l) => {
          if (story && l !== "en" && !available.extra[l]) return null;
          const info = LOCALE_INFO[l];
          const on = l === current;
          return (
            <li key={l}>
              <a
                href={active.includes(l) ? localizedPath(l, stripLocale(path)) : targetHref(path, l, available)}
                hrefLang={info.hreflang}
                lang={info.htmlLang}
                aria-current={on ? "true" : undefined}
                onClick={() => remember(l)}
                className={`inline-flex min-h-9 items-center rounded px-1.5 ${on ? "font-semibold text-silver" : "hover:text-blue-2"}`}
              >
                {info.native}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * A gentle, dismissible suggestion for people whose browser prefers a language we have, shown only after
 * hydration (so it is never part of the HTML crawlers index) and never as a redirect.
 */
export function LanguageSuggestion({ available }: { available: Available }) {
  const path = usePathname() || "/";
  const current = localeFromPath(path);
  const active = useStory(path).join(" ");
  const [target, setTarget] = useState<Locale | null>(null);
  useEffect(() => {
    try {
      if (readCookie() || localStorage.getItem("cs2p_lang_dismissed")) return;
      const wanted = (navigator.languages ?? [navigator.language]).map((x) => x.toLowerCase().split("-")[0]).find((x) => isLocale(x));
      if (!wanted || wanted === current || !isLocale(wanted)) return;
      // Only suggest where a translation of this page exists (or from the English home page).
      const en = stripLocale(path);
      if (wanted !== "en" && !active.split(" ").includes(wanted) && !available.common.includes(en) && !available.extra[wanted]?.includes(en)) return;
      setTarget(wanted);
    } catch {
      // Storage or cookies blocked: no suggestion.
    }
  }, [path, current, available, active]);
  if (!target) return null;
  const info = LOCALE_INFO[target];
  const dismiss = () => {
    try { localStorage.setItem("cs2p_lang_dismissed", "1"); } catch { /* ignore */ }
    setTarget(null);
  };
  const href = target === "en" ? stripLocale(path) : localizedPath(target, stripLocale(path));
  return (
    <div role="region" aria-label={info.native} lang={info.htmlLang} dir={info.dir} className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-xl border border-line-2 bg-ink-2 p-3 text-sm shadow-2xl">
      <span className="min-w-0 flex-1 text-silver">{SUGGEST[target]}</span>
      <a href={href} hrefLang={info.hreflang} onClick={() => remember(target)} className="btn btn-primary btn-sm">{info.native}</a>
      <button type="button" onClick={dismiss} className="btn btn-ghost btn-sm" aria-label={DISMISS[target]}>✕</button>
    </div>
  );
}

/** "This page is available in your language" in each language (the banner speaks the suggested language). */
const SUGGEST: Record<Locale, string> = {
  bg: "Тази страница е достъпна и на български.",
  fi: "Tämä sivu on saatavilla myös suomeksi.",
  el: "Αυτή η σελίδα διατίθεται και στα ελληνικά.",
  sv: "Den här sidan finns också på svenska.",
  it: "Questa pagina è disponibile anche in italiano.",
  nl: "Deze pagina is ook beschikbaar in het Nederlands.",
  cs: "Tato stránka je k dispozici také v češtině.",
  da: "Denne side findes også på dansk.",
  hu: "Ez az oldal magyarul is elérhető.",
  ro: "Această pagină este disponibilă și în română.",
  en: "This page is also available in English.",
  es: "Esta página también está disponible en español.",
  pt: "Esta página também está disponível em português.",
  ru: "Эта страница доступна на русском языке.",
  de: "Diese Seite gibt es auch auf Deutsch.",
  fr: "Cette page est aussi disponible en français.",
  tr: "Bu sayfa Türkçe olarak da mevcut.",
  pl: "Ta strona jest dostępna także po polsku.",
  uk: "Ця сторінка доступна українською мовою.",
  zh: "此页面也提供简体中文版本。",
  he: "הדף הזה זמין גם בעברית.",
  ar: "هذه الصفحة متاحة أيضًا باللغة العربية.",
};

const DISMISS: Record<Locale, string> = {
  bg: "Затвори",
  fi: "Sulje",
  el: "Κλείσιμο",
  sv: "Stäng",
  it: "Chiudi",
  nl: "Sluiten",
  cs: "Zavřít",
  da: "Luk",
  hu: "Bezárás",
  ro: "Închide",
  en: "Dismiss", es: "Cerrar", pt: "Fechar", ru: "Закрыть", de: "Schließen", fr: "Fermer", tr: "Kapat", pl: "Zamknij", uk: "Закрити", zh: "关闭", he: "סגירה", ar: "إغلاق",
};
