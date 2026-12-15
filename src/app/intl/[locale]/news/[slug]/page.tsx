import { NewsEvidence } from "@/components/NewsEvidence";
import { NewsHeader } from "@/components/News";
import { newsMeta, newsLd } from "@/lib/news-media";
import { JsonLd } from "@/components/JsonLd";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getNews, renderMarkdown } from "@/lib/content";
import { pageContent } from "@/i18n/content";
import { LOCALE_INFO } from "@/i18n/config";
import { NEWS_INDEX, newsSource } from "@/i18n/sources";
import { requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";

type Params = { params: Promise<{ locale: string; slug: string }> };
export const revalidate = 300;

const load = cache(async (language: string, slug: string) => {
  const path = `/news/${slug}`;
  const locale = requirePage(language, path);
  const item = await getNews(slug);
  const source = newsSource(slug);
  if (!item || !source || item.outdatedFlag || item.body !== source.body || item.title !== source.title || item.description !== source.description) notFound();
  return { locale, item, path, text: pageContent(locale, path, source) };
});

export async function generateMetadata({ params }: Params) {
  const { locale: lang, slug } = await params;
  const { locale, item, path, text } = await load(lang, slug);
  const meta = await localizedMeta({ locale, path, title: text.title, description: text.description, type: "article" });
  return newsMeta(item.noindex ? { ...meta, robots: { index: false, follow: true } } : meta, { ...item, title: text.title });
}

export default async function Article({ params }: Params) {
  const { locale: lang, slug } = await params;
  const { locale, item, path, text } = await load(lang, slug);
  const copy = pageContent(locale, "/news", NEWS_INDEX);
  const story = { ...item, title: text.title, description: text.description };
  return <article className="container-x max-w-3xl py-10">
    <Link href={`/${locale}/news`} className="text-blue-2 underline">{copy.title}</Link>
    {item.category === "explainer" && <p className="eyebrow mt-6">{copy.explainer}</p>}
    <h1 className="mt-3 text-4xl font-bold">{text.title}</h1>
    <p className="mt-4 text-lg">{text.description}</p>
    <NewsHeader item={story} lang={LOCALE_INFO[locale].htmlLang} label={copy.published} />
    <JsonLd data={newsLd(story, `/${locale}${path}`, LOCALE_INFO[locale].htmlLang)} />
    <TranslationNotice locale={locale} path={path} />
    <div className="prose-cs mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(text.body) }} />
    <NewsEvidence slug={item.slug} locale={locale} />
    {item.sourceUrl && <p className="mt-6">{copy.source} · <a href={item.sourceUrl} rel="noopener nofollow" className="text-blue-2 underline">{item.sourceName}</a></p>}
  </article>;
}
