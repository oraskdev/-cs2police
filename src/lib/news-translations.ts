import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { PREFIXED_LOCALES, isPrefixedLocale, type PrefixedLocale } from "@/i18n/config";
import { hasPage, pageContent } from "@/i18n/content";
import { newsSource } from "@/i18n/sources";

export type StoryText = { title: string; description: string; body: string };
type Original = StoryText & { slug: string; outdatedFlag?: string | null };

export function storyHash(item: StoryText) {
  return createHash("sha256").update([item.title, item.description, item.body].join("\x1f")).digest("hex");
}

export function dictionaryStory(item: Original, locale: PrefixedLocale) {
  const path = "/news/" + item.slug;
  const source = newsSource(item.slug);
  if (item.outdatedFlag || !source || !hasPage(locale, path) || storyHash(item) !== storyHash(source)) return null;
  return pageContent(locale, path, source);
}

// Daily editions and their numbered recovery supplements, including the initial launch edition on redeploy.
// English CMS edits are authoritative. Never translate a replaced source or a draft.
export async function queueDailyTranslations(file: string, articles: Original[]) {
  if (!/^\d{4}-\d{2}-\d{2}(?:-supplement-[1-9]\d*)?\.json$/.test(file) || file < "2026-12-16.json") return;
  const originals = await db.contentItem.findMany({
    where: { type: "NEWS", locale: "en", status: "PUBLISHED", outdatedFlag: null,
      slug: { in: articles.map(a => a.slug) }, provenance: { path: ["edition"], equals: file } },
    select: { title: true, description: true, body: true, slug: true },
  });
  const sources = new Map(articles.map(a => [a.slug, storyHash(a)]));
  const jobs = originals.flatMap(item => {
    const sourceHash = storyHash(item);
    if (sources.get(item.slug) !== sourceHash) return [];
    return PREFIXED_LOCALES.filter(l => !dictionaryStory(item, l)).map(locale => ({ slug: item.slug, locale, sourceHash }));
  });
  const { count } = await db.newsTranslation.createMany({ data: jobs, skipDuplicates: true });
  if (count) console.info("Daily news translations queued", JSON.stringify({ file, count }));
}

// This query also drives admin review and SEO. Do not expose a stale translation
// after an edit, unpublish or withdrawal. Never load article bodies for navigation.
export async function readyNews(locale?: string, slugs?: string[]) {
  if (slugs && !slugs.length) return [];
  const rows = await db.$queryRaw<{ slug: string; locale: string; readyAt: Date }[]>(Prisma.sql`
    SELECT t.slug, t.locale, t."readyAt" FROM "NewsTranslation" t
    JOIN "ContentItem" c ON c.slug = t.slug AND c.type = 'NEWS' AND c.locale = 'en'
    WHERE t.status = 'READY' AND c.status = 'PUBLISHED' AND c."outdatedFlag" IS NULL
      ${locale ? Prisma.sql`AND t.locale = ${locale}` : Prisma.empty}
      ${slugs ? Prisma.sql`AND t.slug IN (${Prisma.join(slugs)})` : Prisma.empty}
      AND t."sourceHash" = encode(sha256(convert_to(c.title || chr(31) || c.description || chr(31) || c.body, 'UTF8')), 'hex')
  `);
  return rows.filter((row): row is typeof row & { locale: PrefixedLocale } => isPrefixedLocale(row.locale));
}

export async function translatedStories(locale: PrefixedLocale, items: Original[]) {
  const texts = new Map<string, StoryText>();
  const missing = new Map<string, string>();
  for (const item of items) {
    if (item.outdatedFlag) continue;
    const text = dictionaryStory(item, locale);
    if (text) texts.set(item.slug, text);
    else missing.set(item.slug, storyHash(item));
  }
  if (missing.size) {
    const rows = await db.newsTranslation.findMany({
      where: { locale, status: "READY", slug: { in: [...missing.keys()] } },
      select: { slug: true, title: true, description: true, body: true, sourceHash: true },
    });
    for (const { slug, title, description, body, sourceHash } of rows) {
      if (title && description && body && missing.get(slug) === sourceHash) texts.set(slug, { title, description, body });
    }
  }
  return texts;
}
