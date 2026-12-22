import Link from "next/link";
import type { Locale, PrefixedLocale } from "@/i18n/config";
import { availablePaths, pageContent } from "@/i18n/content";
import { getT } from "@/i18n/messages";
import { localizedPath } from "@/i18n/pages";
import { predictionText } from "@/i18n/predictions";
import { NEWS_INDEX } from "@/i18n/sources";
import { homeHighlights, sharedPublication } from "@/lib/home-news";
import { NEWS_AUTHOR } from "@/lib/news-media";
import { db } from "@/lib/db";
import { readyNews, translatedStories } from "@/lib/news-translations";
import { HUB } from "@/lib/predictions/plan";
import { NewsCard, Stamp } from "./News";
import { SectionHead } from "./ui";

async function newsSlugs(locale: PrefixedLocale) {
  const slugs = availablePaths(locale)
    .filter((path) => path.startsWith("/news/"))
    .map((path) => path.slice(6));
  for (const row of await readyNews(locale)) slugs.push(row.slug);
  return slugs;
}

async function highlights(locale: Locale) {
  const slugs = locale === "en" ? undefined : await newsSlugs(locale);
  const items = await db.contentItem.findMany({
    where: { type: "NEWS", status: "PUBLISHED", locale: "en", outdatedFlag: null, slug: slugs ? { in: slugs } : undefined },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
    take: 36,
    select: { id: true, slug: true, category: true, title: true, description: true, publishedAt: true, createdAt: true, updatedAt: true, body: locale !== "en" },
  });
  const covers = await db.newsImage.findMany({
    where: { slug: { in: items.map(item => item.slug) } },
    select: { slug: true, createdAt: true },
  });
  if (locale === "en") return homeHighlights(items, covers);
  const translations = await translatedStories(locale, items);
  return homeHighlights(items
    .flatMap((item) => {
      const text = translations.get(item.slug);
      return text ? [{ ...item, title: text.title, description: text.description }] : [];
    }), covers);
}

export async function HomeCoverage({ locale = "en" }: { locale?: Locale }) {
  const en = locale === "en";
  const news = await highlights(locale).catch(() => []);
  const publication = sharedPublication(news);
  const copy = en ? NEWS_INDEX : pageContent(locale, "/news", NEWS_INDEX);
  const t = getT(locale);
  const label = t("nav:/news", "News");
  const predictions = predictionText[locale];
  return (
    <div className="container-x py-10 md:py-12">
      <section aria-labelledby="news-h">
        <SectionHead
          eyebrow={label}
          title={en ? "CS2 updates, explained" : copy.title}
          action={
            <Link href={localizedPath(locale, "/news")} className="btn btn-ghost">
              {en ? "All news" : label}
            </Link>
          }
        />
        <h2 id="news-h" className="sr-only">
          {label}
        </h2>
        {news.length > 0 ? (
          <div>
            {publication && (
              <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-mute">
                <span className="font-semibold text-blue-2">{NEWS_AUTHOR}</span>
                <span aria-hidden="true">·</span>
                <Stamp date={publication} lang={locale} />
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              {news.map((item) => (
                <NewsCard
                  key={item.id}
                  href={localizedPath(locale, "/news/" + item.slug)}
                  item={item}
                  lang={locale}
                  sharedByline={!!publication}
                />
              ))}
            </div>
          </div>
        ) : (
          <p className="panel p-5 text-mute">
            {en ? (
              <>
                No reviewed articles have been published yet. Official patch notes are tracked in the{" "}
                <Link className="text-blue-2 underline underline-offset-4" href="/patch-tracker">
                  patch tracker
                </Link>{" "}
                as soon as Valve posts them.
              </>
            ) : (
              copy.empty
            )}
          </p>
        )}
      </section>
      <section aria-labelledby="predictions-h" className="mt-7">
        <Link
          href={localizedPath(locale, HUB)}
          prefetch={false}
          className="group flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-cyan-400/40 bg-[linear-gradient(115deg,#122d50,#0a172c_68%,#103955)] p-6 hover:border-cyan-300 sm:p-8"
        >
          <div className="max-w-2xl">
            <p className="eyebrow flex items-center gap-2">
              <span aria-hidden="true" className="size-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#67e8f9]" />
              {t("nav:/esports", "Esports")} · GuessFC
            </p>
            <h2 id="predictions-h" className="mt-2 text-3xl font-bold text-silver">
              {en ? "Free CS2 esports predictions" : predictions.title}
            </h2>
            <p className="mt-3 leading-7 text-silver">{predictions.intro}</p>
          </div>
          <span className="btn btn-primary !whitespace-normal py-3 text-center">
            {en ? "View predictions" : t("nav:/cs2-predictions", "Predictions")}{" "}
            <span aria-hidden="true" className="rtl:rotate-180">
              →
            </span>
          </span>
        </Link>
      </section>
    </div>
  );
}
