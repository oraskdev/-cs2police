"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { makeT, type Messages, type T } from "./t";

type Ctx = { locale: Locale; messages: Messages | null };
const I18nContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, messages: null });

/**
 * Wraps localized pages. Messages arrive as a prop from the server layout, so client components render the right
 * language on the first paint (no flash of English). English pages have no provider and use the inline text.
 */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages | null; children: ReactNode }) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

export function useT(): T {
  const { messages } = useContext(I18nContext);
  return useMemo(() => makeT(messages), [messages]);
}
