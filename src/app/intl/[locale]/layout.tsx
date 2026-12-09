import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Snow } from "@/components/Snow";
import { isFestive } from "@/lib/season";
import { I18nProvider } from "@/i18n/client";
import { PREFIXED_LOCALES, isPrefixedLocale } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";

/**
 * Localized pages (spec section 30). Public URLs are /{locale}/…; src/proxy.ts rewrites them to this internal tree
 * and redirects anyone who requests /intl/… directly. <html lang/dir> is set by the root layout from the URL.
 */
export const revalidate = 300;
// Unknown locales 404 in the layout below; each page 404s untranslated paths.
export const dynamicParams = true;

export function generateStaticParams() {
  return PREFIXED_LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isPrefixedLocale(locale)) notFound();
  return (
    <I18nProvider locale={locale} messages={messagesFor(locale)}>
      {isFestive() && <Snow />}
      <Header locale={locale} />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer locale={locale} />
    </I18nProvider>
  );
}
