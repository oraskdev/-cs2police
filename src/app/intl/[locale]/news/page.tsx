import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { NewsCard } from "@/components/News";
import { LOCALE_INFO } from "@/i18n/config";
import { publishedNews } from "@/lib/content";
import { hasPage, pageContent } from "@/i18n/content";
import { NEWS_INDEX, newsSource } from "@/i18n/sources";
import { requirePage } from "@/i18n/route";
import { localizedMeta } from "@/lib/i18n-seo";

type Params = { params: Promise<{ locale: string }> };
export const revalidate = 300;

export async function generateMetadata({ params }: Params) {
  const locale = requirePage((await params).locale, "/news");
  const copy = pageContent(locale, "/news", NEWS_INDEX);
  return localizedMeta({ locale, path: "/news", title: copy.title, description: copy.description });
}

export default async function NewsIndex({ params }: Params) {
  const locale = requirePage((await params).locale, "/news");
  const copy = pageContent(locale, "/news", NEWS_INDEX);
  const articles = (await publishedNews(200)).flatMap((item) => {
    const path = `/news/${item.slug}`;
    const source = newsSource(item.slug);
    if (!source || !hasPage(locale, path) || item.body !== source.body || item.title !== source.title || item.description !== source.description || item.outdatedFlag) return [];
    return [{ item, path, text: pageContent(locale, path, source) }];
  });
  return <div className="container-x py-10">
    <h1 className="text-4xl font-bold">{copy.title}</h1>
    <p className="mt-4 max-w-3xl text-mute">{copy.description}</p>
    <TranslationNotice locale={locale} path="/news" />
    <ul className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {articles.map(({ item, path, text }) => <li key={path}>
        <NewsCard href={`/${locale}${path}`} item={{ ...item, title: text.title, description: text.description }} lang={LOCALE_INFO[locale].htmlLang} />
      </li>)}
    </ul>
    {articles.length === 0 && <p>{copy.empty}</p>}
  </div>;
}
