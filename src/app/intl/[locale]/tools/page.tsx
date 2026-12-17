import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import type { Metadata } from "next";
import { breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolDirectory } from "@/components/ToolDirectory";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { IconTile, deptStyle } from "@/components/icons/ToolIcon";
import { DEPARTMENTS, departmentPath, toolsInDepartment } from "@/tools/departments";
import { visibleTools } from "@/lib/visible-tools";
import { TOOLS_EN } from "@/i18n/sources/home";
import { departmentSource } from "@/i18n/sources";
import { hasPage, linker, localizedCard, pageContent } from "@/i18n/content";
import { getT } from "@/i18n/messages";
import { LOCALE_INFO } from "@/i18n/config";
import { pageLocale, requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";

const PATH = "/tools";
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = pageLocale((await params).locale, PATH);
  if (!locale) return {};
  const c = pageContent(locale, PATH, TOOLS_EN);
  const count = new Intl.NumberFormat(LOCALE_INFO[locale].htmlLang).format((await visibleTools()).length);
  const label = getT(locale)("dir.toolCount", "Tools: {n}", { n: count });
  return localizedMeta({ locale, path: PATH, title: c.title, description: `${label}. ${c.description}` });
}

export default async function LocalizedToolsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requirePage((await params).locale, PATH);
  const c = pageContent(locale, PATH, TOOLS_EN);
  const t = getT(locale);
  const L = linker(locale);
  const nf = new Intl.NumberFormat(LOCALE_INFO[locale].htmlLang);
  const all = await visibleTools();
  // Translated departments; tools without a translation keep their English name and blurb, marked lang="en".
  const depts = DEPARTMENTS.map((d) => {
    const path = departmentPath(d.slug);
    const src = departmentSource(d.slug);
    const x = src && hasPage(locale, path) ? pageContent(locale, path, src) : null;
    return { ...d, name: x?.name ?? d.name, tagline: x?.tagline ?? d.tagline, href: L(path), en: !x };
  });
  const tools = all.map((tool) => {
    const card = localizedCard(locale, tool);
    return { slug: tool.slug, name: card.t.name, blurb: card.t.blurb, department: tool.department, keywords: tool.keywords, href: card.href, lang: card.lang, deptLabel: card.deptLabel };
  });
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: t("crumb.home", "Home"), href: L("/") }, { name: t("crumb.tools", "Tools") }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{c.eyebrow}</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">{c.h1}</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">{c.intro.replace("{n}", nf.format(tools.length))}</p>
        <TranslationNotice locale={locale} path={PATH} />
      </header>
      <PredictionLink locale={locale} />

      <section className="mt-8" aria-labelledby="depts-h">
        <h2 id="depts-h" className="sr-only">{t("dir.departments", "Tool departments")}</h2>
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {depts.map((d) => {
            const n = toolsInDepartment(all, d.slug).length;
            return (
              <li key={d.slug}>
                <Link href={d.href} prefetch={false} className="panel panel-hover group flex h-full min-w-0 flex-col gap-3 p-3 sm:p-4" style={deptStyle(d.slug)} data-dept-card={d.slug} lang={d.en ? "en" : undefined}>
                  <span className="flex flex-col gap-2 xs:flex-row xs:items-center xs:gap-3">
                    <IconTile department={d.slug} />
                    <span className="min-w-0">
                      <span className="display block font-semibold leading-tight text-silver group-hover:text-blue-2">{d.name}</span>
                      <span className="mono dept-label block text-xs">{t("dir.toolCount", "Tools: {n}", { n: nf.format(n) })}</span>
                    </span>
                  </span>
                  <span className="hidden text-sm leading-snug text-mute sm:block">{d.tagline}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <ToolDirectory tools={tools} departments={depts.map((d) => ({ id: d.slug, label: d.name, tagline: d.tagline, href: d.href }))} />
      <JsonLd data={breadcrumbLd([{ name: t("crumb.home", "Home"), path: L("/") }, { name: t("crumb.tools", "Tools"), path: L("/tools") }])} />
    </div>
  );
}
