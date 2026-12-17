import { PredictionLink } from "@/components/predictions/PredictionLink";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { NewsCard } from "@/components/News";
import { LOCALE_INFO } from "@/i18n/config";
import { db } from "@/lib/db";
import { readyNews, translatedStories } from "@/lib/news-translations";
import { notFound } from "next/navigation";
import { availablePaths, pageContent } from "@/i18n/content";
import { NEWS_INDEX } from "@/i18n/sources";
import { requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";

type Params = { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> };
const size = 60;
function pageNumber(value?: string) {
  if (value === undefined) return 1;
  if (!/^[1-9]\d{0,4}$/.test(value)) notFound();
  return Number(value);
}
export const revalidate = 60;

export async function generateMetadata({ params, searchParams }: Params) {
  const locale = requirePage((await params).locale, "/news");
  const copy = pageContent(locale, "/news", NEWS_INDEX);
  if (pageNumber((await searchParams).page) > 1) return { title: copy.title, robots: { index: false, follow: true } };
  return localizedMeta({ locale, path: "/news", title: copy.title, description: copy.description });
}

export default async function NewsIndex({ params, searchParams }: Params) {
  const locale = requirePage((await params).locale, "/news");
  const copy = pageContent(locale, "/news", NEWS_INDEX);
  const page = pageNumber((await searchParams).page);
  const slugs = availablePaths(locale).filter(p => p.startsWith("/news/")).map(p => p.slice(6));
  for (const row of await readyNews(locale)) slugs.push(row.slug);
  const rows = await db.contentItem.findMany({
    where: { type: "NEWS", status: "PUBLISHED", locale: "en", outdatedFlag: null, slug: { in: slugs } },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }], take: size + 1, skip: (page - 1) * size,
  });
  if (!rows.length && page > 1) notFound();
  const items = rows.slice(0, size);
  const translations = await translatedStories(locale, items);
  const articles = items.flatMap(item => {
    const text = translations.get(item.slug);
    return text ? [{ item, path: "/news/" + item.slug, text }] : [];
  });
  const base = "/" + locale + "/news";
  return <div className="container-x py-10">
    <h1 className="text-4xl font-bold">{copy.title}</h1>
    <p className="mt-4 max-w-3xl text-mute">{copy.description}</p>
    <TranslationNotice locale={locale} path="/news" />
      <PredictionLink locale={locale} />
    <ul className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {articles.map(({ item, path, text }) => <li key={path}>
        <NewsCard href={`/${locale}${path}`} item={{ ...item, title: text.title, description: text.description }} lang={LOCALE_INFO[locale].htmlLang} />
      </li>)}
    </ul>
    <nav className="mt-6 flex gap-6 text-blue-2 underline" aria-label={copy.title}>
      {page > 1 && <a rel="prev" href={page === 2 ? base : base + "?page=" + (page - 1)}>‹ {page - 1}</a>}
      {rows.length > size && <a rel="next" href={base + "?page=" + (page + 1)}>{page + 1} ›</a>}
    </nav>
    {articles.length === 0 && <p>{copy.empty}</p>}
  </div>;
}
