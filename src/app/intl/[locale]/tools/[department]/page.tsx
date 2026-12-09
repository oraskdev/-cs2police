import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { abs, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { IconTile, deptStyle } from "@/components/icons/ToolIcon";
import { DEPARTMENTS, departmentPath, getDepartment, toolsInDepartment } from "@/tools/departments";
import { visibleTools } from "@/app/(site)/tools/visible";
import { departmentSource } from "@/i18n/sources";
import { deptLabel, hasPage, linker, localizedCard, pageContent } from "@/i18n/content";
import { getT } from "@/i18n/messages";
import { PREFIXED_LOCALES, LOCALE_INFO } from "@/i18n/config";
import { localizedPath } from "@/i18n/pages";
import { pageLocale, requirePage } from "@/i18n/route";
import { inLanguage, localizedMeta } from "@/lib/i18n-seo";

// Rendered on demand (and cached): Next.js does not prerender these two-level params reliably. requirePage() 404s any
// page that is not translated, so nothing beyond the translated set is reachable.
export const dynamicParams = true;
export const revalidate = 300;

// Bottom-up as well as per-locale: two levels below [locale], Next.js may call this without the parent's params.
export function generateStaticParams({ params }: { params?: { locale?: string } }) {
  const forLocale = (locale: (typeof PREFIXED_LOCALES)[number]) => DEPARTMENTS.filter((d) => hasPage(locale, departmentPath(d.slug))).map((d) => ({ locale, department: d.slug }));
  const one = PREFIXED_LOCALES.find((l) => l === params?.locale);
  return one ? forLocale(one).map(({ department }) => ({ department })) : PREFIXED_LOCALES.flatMap(forLocale);
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; department: string }> }): Promise<Metadata> {
  const p = await params;
  const d = getDepartment(p.department);
  const locale = d ? pageLocale(p.locale, departmentPath(d.slug)) : null;
  const src = d ? departmentSource(d.slug) : null;
  if (!d || !locale || !src) return {};
  const c = pageContent(locale, departmentPath(d.slug), src);
  return localizedMeta({ locale, path: departmentPath(d.slug), title: c.title, description: c.description, ogTitle: c.name });
}

/** Localized department landing: translated summary and tool list; the long English guide sections are linked. */
export default async function LocalizedDepartmentPage({ params }: { params: Promise<{ locale: string; department: string }> }) {
  const p = await params;
  const d = getDepartment(p.department);
  const src = d ? departmentSource(d.slug) : null;
  if (!d || !src) notFound();
  const enPath = departmentPath(d.slug);
  const locale = requirePage(p.locale, enPath);
  const c = pageContent(locale, enPath, src);
  const t = getT(locale);
  const L = linker(locale);
  const nf = new Intl.NumberFormat(LOCALE_INFO[locale].htmlLang);
  const tools = toolsInDepartment(await visibleTools(), d.slug);
  const others = DEPARTMENTS.filter((o) => o.slug !== d.slug);
  const path = localizedPath(locale, enPath);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10" style={deptStyle(d.slug)}>
      <Crumbs items={[{ name: t("crumb.home", "Home"), href: L("/") }, { name: t("crumb.tools", "Tools"), href: L("/tools") }, { name: c.name }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{t("dept.eyebrow", "Tool department · free tools: {n}", { n: nf.format(tools.length) })}</p>
        <div className="mt-3 flex items-center gap-4" data-h1-row="">
          <IconTile department={d.slug} size="lg" />
          <h1 className="min-w-0 text-3xl font-bold leading-tight md:text-[2.6rem]">{c.h1}</h1>
        </div>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{c.intro}</p>
        <TranslationNotice locale={locale} path={enPath} />
      </header>

      <section className="mt-10" aria-labelledby="dept-tools-h">
        <h2 id="dept-tools-h" className="text-2xl font-bold">{t("dept.tools", "{name}: tools", { name: c.name })}</h2>
        {tools.length > 0 ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tools.map((x) => <ToolCard key={x.slug} {...localizedCard(locale, x)} compact />)}</div>
        ) : (
          <p className="mt-3 text-mute">{t("dept.empty", "No tools in this department are switched on right now.")}</p>
        )}
      </section>

      <section className="prose-cs mt-12 max-w-3xl">
        <h2>{t("dept.moreTitle", "Background, guides and FAQ")}</h2>
        <p>{t("dept.moreBody", "The in-depth explanations, related guides and answers to common questions for this department are available in English.")} <Link href={enPath} hrefLang="en">{t("tool.moreLink", "Read the English page")}</Link></p>
      </section>

      <section className="mt-14" aria-labelledby="other-depts-h">
        <h2 id="other-depts-h" className="text-2xl font-bold">{t("dept.more", "More tool departments")}</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={L(departmentPath(o.slug))} prefetch={false} className="panel panel-hover group flex h-full min-w-0 items-center gap-3 p-3" style={deptStyle(o.slug)}>
                <IconTile department={o.slug} size="sm" />
                <span className="display min-w-0 font-semibold leading-tight text-silver group-hover:text-blue-2">{deptLabel(locale, o.slug)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-mute"><Link href={L("/tools")} className="text-blue-2 underline underline-offset-4">{t("dept.all", "Every free CS2 tool on one page")}</Link></p>
      </section>

      <JsonLd data={breadcrumbLd([{ name: t("crumb.home", "Home"), path: L("/") }, { name: t("crumb.tools", "Tools"), path: L("/tools") }, { name: c.name, path }])} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: c.title,
        description: c.description,
        url: abs(path),
        inLanguage: inLanguage(locale),
        mainEntity: { "@type": "ItemList", numberOfItems: tools.length, itemListElement: tools.map((x, i) => { const card = localizedCard(locale, x); return { "@type": "ListItem", position: i + 1, name: card.t.name, url: abs(card.href ?? `/${x.slug}`) }; }) },
      }} />
    </div>
  );
}
