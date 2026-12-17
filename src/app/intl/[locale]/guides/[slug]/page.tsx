import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getGuide } from "@/content/guides";
import { getTool } from "@/tools/registry";
import { articleLd, breadcrumbLd, faqLd } from "@/lib/seo";
import { renderMarkdown } from "@/lib/content";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { guideSource } from "@/i18n/sources";
import { hasPage, linker, localizedCard, pageContent } from "@/i18n/content";
import { getT } from "@/i18n/messages";
import { PREFIXED_LOCALES } from "@/i18n/config";
import { LOCALIZED_GUIDES, localizedPath } from "@/i18n/pages";
import { pageLocale, requirePage } from "@/i18n/route";
import { inLanguage, localizedMeta } from "@/lib/i18n-seo";

// Rendered on demand (and cached): Next.js does not prerender these two-level params reliably. requirePage() 404s any
// page that is not translated, so nothing beyond the translated set is reachable.
export const dynamicParams = true;
export const revalidate = 300;

// Bottom-up as well as per-locale: two levels below [locale], Next.js may call this without the parent's params.
export function generateStaticParams({ params }: { params?: { locale?: string } }) {
  const forLocale = (locale: (typeof PREFIXED_LOCALES)[number]) => LOCALIZED_GUIDES.filter((slug) => hasPage(locale, `/guides/${slug}`)).map((slug) => ({ locale, slug }));
  const one = PREFIXED_LOCALES.find((l) => l === params?.locale);
  return one ? forLocale(one).map(({ slug }) => ({ slug })) : PREFIXED_LOCALES.flatMap(forLocale);
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const p = await params;
  const enPath = `/guides/${p.slug}`;
  const locale = pageLocale(p.locale, enPath);
  const src = guideSource(p.slug);
  const g = getGuide(p.slug);
  if (!locale || !src || !g) return {};
  const c = pageContent(locale, enPath, src);
  return localizedMeta({ locale, path: enPath, title: c.title, description: c.description, type: "article" });
}

/** Localized guide: the practical sections (how to report, what happens next, what not to do) plus the FAQ. */
export default async function LocalizedGuidePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const p = await params;
  const g = getGuide(p.slug);
  const src = guideSource(p.slug);
  if (!g || !src) notFound();
  const enPath = `/guides/${g.slug}`;
  const locale = requirePage(p.locale, enPath);
  const c = pageContent(locale, enPath, src);
  const t = getT(locale);
  const L = linker(locale);
  const path = localizedPath(locale, enPath);
  // Links inside the guide body stay in the locale where the target page is translated.
  const body = c.sections.map((s) => `## ${s.heading}\n\n${s.body}`).join("\n\n").replace(/\]\((\/[^)\s]*)\)/g, (_, href: string) => `](${L(href)})`);
  const tools = g.relatedTools.map(getTool).filter((x): x is NonNullable<typeof x> => !!x && x.status === "live");
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: t("crumb.home", "Home"), href: L("/") }, { name: t("crumb.guides", "Guides"), href: "/guides" }, { name: c.title }]} />
      <div className="mt-5 max-w-3xl">
        <article className="min-w-0">
          <header>
            <p className="eyebrow">{t("crumb.guides", "Guides")}</p>
            <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.5rem]">{c.title}</h1>
            <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{c.summary}</p>
            <p className="mt-3 text-sm text-dim">{t("guide.byline", "By the CS2Police editorial team · Last reviewed")} <time dateTime={g.updated}>{g.updated}</time></p>
            <TranslationNotice locale={locale} path={enPath} />
          </header>
          <div className="prose-cs mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
          {g.slug === "how-to-report-a-cheater-in-cs2" && <p className="mt-6 text-sm text-mute">{t("guide.full", "The complete guide, including what Valve has not disclosed and how to check the public ban record later, is in English:")} <Link href={enPath} hrefLang="en" className="text-blue-2 underline">{t("tool.moreLink", "Read the English page")}</Link></p>}
          {c.faq.length > 0 && (
            <section className="mt-10">
              <h2 className="text-2xl font-bold">{t("tool.faq", "Frequently asked questions")}</h2>
              <div className="mt-2">{c.faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
            </section>
          )}
          <section className="mt-10">
            <h2 className="text-xl font-bold">{t("tool.sources", "Sources")}</h2>
            <ul className="prose-cs mt-2" lang="en">{g.sources.map((s) => <li key={s.url}><a href={s.url} rel="noopener nofollow" target="_blank">{s.label}</a></li>)}</ul>
          </section>
        </article>
      <PredictionLink locale={locale} topic={g.slug} />
      </div>
      {tools.length > 0 && (
        <section className="mt-14" aria-labelledby="gt-h">
          <h2 id="gt-h" className="text-2xl font-bold">{t("guide.tools", "Tools for this guide")}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{tools.map((x) => <ToolCard key={x.slug} {...localizedCard(locale, x)} />)}</div>
        </section>
      )}
      <JsonLd data={breadcrumbLd([{ name: t("crumb.home", "Home"), path: L("/") }, { name: t("crumb.guides", "Guides"), path: "/guides" }, { name: c.title, path }])} />
      <JsonLd data={{ ...articleLd({ title: c.title, description: c.description, path, published: g.published, modified: g.updated }), inLanguage: inLanguage(locale) }} />
      {c.faq.length > 0 && <JsonLd data={{ ...faqLd(c.faq), inLanguage: inLanguage(locale) }} />}
    </div>
  );
}
