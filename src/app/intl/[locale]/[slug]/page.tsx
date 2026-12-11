import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { ToolPage } from "@/components/ToolPage";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { getSetting } from "@/lib/settings";
import { LOCALIZED_TOOLS } from "@/i18n/pages";
import { pageContent } from "@/i18n/content";
import { toolSource } from "@/i18n/sources";
import { pageLocale, requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";

export const dynamicParams = true;
export const revalidate = 300;

// Locales can launch with guides before tools. Cache each available tool on first request.
export function generateStaticParams() {
  return [];
}

async function load(localeParam: string, slug: string, strict: boolean) {
  const path = `/${slug}`;
  const tool = (LOCALIZED_TOOLS as readonly string[]).includes(slug) ? getTool(slug) : undefined;
  if (!tool) return strict ? notFound() : null;
  const locale = strict ? requirePage(localeParam, path) : pageLocale(localeParam, path);
  if (!locale) return null;
  const src = toolSource(slug);
  const c = src ? pageContent(locale, path, src) : null;
  return { locale, path, tool, c };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const p = await params;
  const r = await load(p.locale, p.slug, false);
  if (!r || !r.c) return {};
  const disabled = !!(await getSetting("tools.overrides").catch(() => ({} as Record<string, { disabled?: boolean }>)))[r.tool.slug]?.disabled;
  const meta = await localizedMeta({ locale: r.locale, path: r.path, title: r.c.title, description: r.c.description });
  return disabled ? { ...meta, robots: { index: false, follow: false } } : meta;
}

export default async function LocalizedToolPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const p = await params;
  const r = await load(p.locale, p.slug, true);
  if (!r || !r.c) notFound();
  const { locale, path, tool, c } = r;
  const o = (await getSetting("tools.overrides"))[tool.slug];
  const Component = TOOL_COMPONENTS[tool.slug];
  // The translated answer-first content; long methodology, examples and FAQ are linked in English (see ToolPage).
  const localized = { ...tool, name: c.name, title: c.title, description: c.description, h1: c.h1, blurb: c.blurb, summary: c.summary, howTo: c.howTo, sections: [], examples: [], faq: [] };
  const effective = o?.disabled ? { ...localized, status: "unavailable" as const, unavailableReason: "This tool has been temporarily disabled by the site team." } : localized;
  return (
    <ToolPage tool={effective} notice={o?.notice} locale={locale} before={<TranslationNotice locale={locale} path={path} />}>
      {Component ? <Component /> : null}
    </ToolPage>
  );
}
