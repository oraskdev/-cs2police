import { afterAll, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { clearReviewCache, reviewEntry, reviewedLocales, setReviewStatus } from "@/lib/i18n-review";
import { storyHash, translatedStories } from "@/lib/news-translations";
import * as usage from "@/lib/usage";
import { scheduleReviews, startEditorialReviews } from "@/lib/jobs/news-review";
import { sitemapUrls } from "@/lib/sitemap";
import { GOOGLE_SECTIONS } from "@/lib/google-focus";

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
const offered = GOOGLE_SECTIONS.translations;
afterAll(async () => { GOOGLE_SECTIONS.translations = offered; await clean(); await db.$disconnect(); });

it("binds automatic approval, sitemap presence and corrections to the exact copies and respects staff", async () => {
  // Review rules apply whenever translations are offered to Google (src/lib/google-focus.ts).
  GOOGLE_SECTIONS.translations = true;
  await clean();
  await db.contentItem.create({ data: { ...source, type: "NEWS", status: "PUBLISHED", provenance: { edition: file } } });
  await db.newsTranslation.create({ data: { ...draft, slug, locale, readyAt: new Date(), status: "READY", sourceHash: storyHash(source) } });
  await scheduleReviews(file, [source], locale);
  await scheduleReviews(file, [source]);
  expect(await db.newsLanguageReview.count({ where: { slug } })).toBe(1);
  expect(await reviewedLocales(path)).toEqual([]);
  await db.newsLanguageReview.updateMany({ where: { slug }, data: { status: "STALE", note: "draft changed" } });
  await db.newsTranslation.updateMany({ where: { slug }, data: { title: "Edición diferente" } });
  await scheduleReviews(file, [source]);
  expect(await db.newsLanguageReview.count({ where: { slug, status: "STALE" } })).toBe(1);
  await db.newsTranslation.updateMany({ where: { slug }, data: draft });
  await scheduleReviews(file, [source]);
  expect(await db.newsLanguageReview.count({ where: { slug, status: "PENDING", note: "revision:" } })).toBe(1);
  await db.newsLanguageReview.deleteMany({ where: { slug, draftHash: { not: storyHash(draft) } } });
  await db.newsLanguageReview.updateMany({ where: { slug }, data: { status: "APPROVED", corrected, reviewedAt: new Date() } });
  clearReviewCache();
  expect(await reviewEntry(locale, path)).toMatchObject({ automated: true, status: "reviewed" });
  expect((await translatedStories(locale, [source])).get(slug)).toEqual(corrected);
  const listed = async () => (await sitemapUrls("languages")).filter(x => x.loc.endsWith("/es" + path));
  expect(await listed()).toHaveLength(1);
  GOOGLE_SECTIONS.translations = false;
  expect(await listed()).toHaveLength(0);
  GOOGLE_SECTIONS.translations = true;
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

it("revises only first-pass holds, leaving unrepaired and staff decisions off the sitemap", async () => {
  await clean();
  await db.contentItem.create({ data: { ...source, type: "NEWS", status: "PUBLISHED", provenance: { edition: file } } });
  for (const language of ["es", "de", "fr", "it"]) {
    await db.newsTranslation.create({ data: { ...draft, slug, locale: language, readyAt: new Date(), status: "READY", sourceHash: storyHash(source) } });
  }
  await scheduleReviews(file, [source]);
  await db.newsLanguageReview.updateMany({ where: { slug }, data: { status: "HELD", attempts: 1, note: "editor hold" } });
  await db.newsLanguageReview.updateMany({ where: { slug, locale: "fr" }, data: { note: "revision: editor hold" } });
  await setReviewStatus({ path, locale: "it", reviewerId: "test", reviewerName: "Tester", status: "machine" });
  vi.stubEnv("OPENAI_API_KEY", "synthetic");
  const fetch = vi.spyOn(usage, "providerFetch").mockImplementation(async (_provider, _url, request) => {
    const input = JSON.parse(String(request?.body));
    const changes = input.instructions.includes("Spanish") ? [{ unit: 0, replacement: corrected.title }] : [];
    const text = JSON.stringify({ changes, decision: "approve" });
    return Response.json({ output: [{ content: [{ type: "output_text", text }] }] });
  });
  let stop = false;
  try {
    startEditorialReviews(() => stop);
    await vi.waitFor(async () => {
      expect(await db.newsLanguageReview.count({ where: { slug, status: "APPROVED" } })).toBe(1);
      expect(await db.newsLanguageReview.count({ where: { slug, status: "HELD" } })).toBe(2);
      expect(await db.newsLanguageReview.count({ where: { slug, status: "STAFF" } })).toBe(1);
    }, { timeout: 8000 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await reviewedLocales(path)).toEqual(["es"]);
    expect((await translatedStories(locale, [source])).get(slug)).toEqual(corrected);
  } finally {
    stop = true;
    fetch.mockRestore();
    vi.unstubAllEnvs();
  }
});
