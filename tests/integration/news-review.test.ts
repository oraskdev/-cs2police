import { afterAll, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearReviewCache, reviewEntry, reviewedLocales, setReviewStatus } from "@/lib/i18n-review";
import { storyHash, translatedStories } from "@/lib/news-translations";
import { scheduleReviews } from "@/lib/jobs/news-review";
import { sitemapUrls } from "@/lib/sitemap";

const slug = "test-daily-review";
const locale = "es";
const path = "/news/" + slug;
const source = { slug, title: "English", description: "This is a test", body: "Test" };
const draft = { title: "Español", description: "Esto es una prueba", body: "Prueba" };
const corrected = { ...draft, title: "Una prueba" };
const file = "2026-12-22.json";
async function clean() {
  await db.translationReview.deleteMany({ where: { locale, path } });
  await db.newsLanguageReview.deleteMany({ where: { slug } });
  await db.newsTranslation.deleteMany({ where: { slug } });
  await db.contentItem.deleteMany({ where: { slug } });
  clearReviewCache();
}
afterAll(async () => { await clean(); await db.$disconnect(); });

it("binds automatic approval, sitemap presence and corrections to the exact copies and respects staff", async () => {
  await clean();
  await db.contentItem.create({ data: { ...source, type: "NEWS", status: "PUBLISHED", provenance: { edition: file } } });
  await db.newsTranslation.create({ data: { ...draft, slug, locale, readyAt: new Date(), status: "READY", sourceHash: storyHash(source) } });
  await scheduleReviews(file, [source], locale);
  await scheduleReviews(file, [source]);
  expect(await db.newsLanguageReview.count({ where: { slug } })).toBe(1);
  expect(await reviewedLocales(path)).toEqual([]);
  await db.newsLanguageReview.updateMany({ where: { slug }, data: { status: "APPROVED", corrected, reviewedAt: new Date() } });
  clearReviewCache();
  expect(await reviewEntry(locale, path)).toMatchObject({ automated: true, status: "reviewed" });
  expect((await translatedStories(locale, [source])).get(slug)).toEqual(corrected);
  const listed = async () => (await sitemapUrls("languages")).filter(x => x.loc.endsWith("/es" + path));
  expect(await listed()).toHaveLength(1);
  await db.newsTranslation.updateMany({ where: { slug }, data: { title: "Otra traducción" } });
  clearReviewCache();
  expect(await listed()).toHaveLength(0);
  expect((await translatedStories(locale, [source])).get(slug)?.title).toBe("Otra traducción");
  await db.newsTranslation.updateMany({ where: { slug }, data: draft });
  await db.contentItem.updateMany({ where: { slug }, data: { title: "Changed source" } });
  clearReviewCache();
  expect(await listed()).toHaveLength(0);
  await db.contentItem.updateMany({ where: { slug }, data: { title: source.title } });
  clearReviewCache();
  expect(await listed()).toHaveLength(1);
  await setReviewStatus({ path, locale, reviewerId: "test", reviewerName: "Tester", status: "machine" });
  expect(await listed()).toHaveLength(0);
});
