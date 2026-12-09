import Link from "next/link";
import type { Metadata } from "next";
import { breadcrumbLd, faqLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { ProfileChecker } from "@/tools/steam/SteamLookup";
import { REPORT_EN } from "@/i18n/sources/home";
import { linker, pageContent } from "@/i18n/content";
import { getT } from "@/i18n/messages";
import { localizedPath } from "@/i18n/pages";
import { pageLocale, requirePage } from "@/i18n/route";
import { inLanguage, localizedMeta } from "@/lib/i18n-seo";

const PATH = "/report-now";
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = pageLocale((await params).locale, PATH);
  if (!locale) return {};
  const c = pageContent(locale, PATH, REPORT_EN);
  return localizedMeta({ locale, path: PATH, title: c.title, description: c.description });
}

/**
 * Localized report preparation: identify the account, pick the category that matches what you saw, then submit
 * the report yourself in CS2 or on Steam. The paid Mass Report flow stays on the English page for now.
 */
export default async function LocalizedReport({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requirePage((await params).locale, PATH);
  const c = pageContent(locale, PATH, REPORT_EN);
  const t = getT(locale);
  const L = linker(locale);
  const [before, mid] = c.faqIntro.split("{guide}");
  const [between, after] = (mid ?? "").split("{bots}");
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: t("crumb.home", "Home"), href: L("/") }, { name: c.crumb }]} />
      <header className="mt-5">
        <p className="eyebrow">{c.eyebrow}</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-6xl">{c.h1}</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#cdd8ea]">{c.lead}</p>
        <TranslationNotice locale={locale} path={PATH} />
      </header>

      <section className="panel mt-8 p-4 md:p-6" aria-labelledby="rp-step1">
        <h2 id="rp-step1" className="text-xl font-bold">{c.step1}</h2>
        <p className="mt-1 text-sm text-mute">{c.step1Lead}</p>
        <div className="mt-4"><ProfileChecker /></div>
      </section>

      <section className="mt-8" aria-labelledby="rp-step2">
        <h2 id="rp-step2" className="text-xl font-bold">{c.step2}</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {c.categories.map((x) => (
            <li key={x.t} className="panel p-4">
              <p className="font-semibold text-silver">{x.t}</p>
              <p className="mt-1 text-sm text-mute">{x.d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8" aria-labelledby="rp-step3">
        <h2 id="rp-step3" className="text-xl font-bold">{c.step3}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <h3 className="font-semibold text-silver">{c.inGameTitle}</h3>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-mute">{c.inGame.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
          <div className="panel p-5">
            <h3 className="font-semibold text-silver">{c.profileTitle}</h3>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-mute">{c.profile.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
        </div>
        <p className="mt-4 text-sm text-mute">{c.honesty}</p>
      </section>

      <section className="panel mt-8 p-5" aria-labelledby="rp-mass">
        <h2 id="rp-mass" className="text-xl font-bold">{c.massTitle}</h2>
        <p className="mt-2 text-sm text-mute">{c.massBody}</p>
        <p className="mt-4"><Link href="/report-now" hrefLang="en" className="btn btn-ghost">{c.massCta}</Link></p>
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="reporting-faq">
        <h2 id="reporting-faq" className="text-2xl font-bold">{c.faqTitle}</h2>
        <p className="mt-3 text-sm leading-relaxed text-mute">
          {before}<Link href={L("/guides/how-to-report-a-cheater-in-cs2")} className="text-blue-2 underline">{c.faqGuideLink}</Link>{between}<Link href="/cs2-report-bot" hrefLang="en" className="text-blue-2 underline">{c.faqBotsLink}</Link>{after}
        </p>
        <div className="mt-5">{c.faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
      </section>

      <JsonLd data={breadcrumbLd([{ name: t("crumb.home", "Home"), path: L("/") }, { name: c.h1, path: localizedPath(locale, PATH) }])} />
      <JsonLd data={{ ...faqLd(c.faq), inLanguage: inLanguage(locale) }} />
    </div>
  );
}
