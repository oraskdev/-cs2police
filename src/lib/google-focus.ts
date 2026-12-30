/**
 * Which public pages Google is asked to index.
 *
 * Between December 8 and 29, 2026 Search Console showed 143 confirmed indexed pages out of 4,075 submitted, and the
 * site's impressions fell from about 1,000 to 15 a day. In that time ~1,970 skin pages earned one impression, and the
 * lineup detail pages and ~800 translations earned none. Google is therefore pointed at the tools, guides, commands,
 * maps, hubs and the news it has actually indexed.
 *
 * Hidden pages stay online, linked and open to every other search engine and assistant (ChatGPT does send visitors to
 * lineup pages): only `googlebot` gets noindex, and the pages leave the sitemaps. To bring a section back, switch it on
 * here; nothing else needs to change.
 */
import type { Metadata } from "next";
import { db } from "./db";
import { PREFIXED_LOCALES } from "@/i18n/config";

export const GOOGLE_SECTIONS: Record<"skinDetails" | "lineupDetails" | "translations", boolean> = { skinDetails: false, lineupDetails: false, translations: false };

/** A story gets this long to be indexed. After that it stays only if Google has indexed it. */
export const NEWS_TRIAL_DAYS = 7;

const LOCALIZED = new RegExp(`^/(?:${PREFIXED_LOCALES.join("|")})(?:/|$)`);

/** Path rules. News stories depend on data instead: see newsForGoogle. */
export function hiddenFromGoogle(path: string, sections = GOOGLE_SECTIONS): boolean {
  if (LOCALIZED.test(path)) return !sections.translations;
  if (/^\/skins\/[^/]+$/.test(path) && path !== "/skins/portfolio") return !sections.skinDetails;
  if (/^\/lineups\/[^/]+\/[^/]+$/.test(path)) return !sections.lineupDetails;
  return false;
}

/** Adds a Google-only noindex. Pages that are already noindex for everyone are left as they are. */
export function withoutGoogle(meta: Metadata): Metadata {
  const robots = meta.robots;
  if (robots && typeof robots === "object" && robots.index === false) return meta;
  return { ...meta, robots: { ...(robots && typeof robots === "object" ? robots : { index: true, follow: true }), googleBot: { index: false, follow: true } } };
}

export function newsKept(story: { publishedAt: Date | null; createdAt: Date }, indexed: boolean, now = Date.now()): boolean {
  return indexed || now - (story.publishedAt ?? story.createdAt).getTime() < NEWS_TRIAL_DAYS * 86_400_000;
}

/** News paths that Search Console last reported as indexed (kept current by the seo.inspect job). */
export async function indexedNewsPaths(): Promise<Set<string>> {
  const rows = await db.seoUrlStatus.findMany({ where: { path: { startsWith: "/news/" }, verdict: "PASS" }, select: { path: true } });
  return new Set(rows.map((r) => r.path));
}

/** Decision for one story page. If the data cannot be read the story stays visible to Google. */
export async function newsForGoogle(slug: string): Promise<boolean> {
  try {
    const [story, status] = await Promise.all([
      db.contentItem.findFirst({ where: { type: "NEWS", locale: "en", status: "PUBLISHED", slug }, select: { publishedAt: true, createdAt: true } }),
      db.seoUrlStatus.findFirst({ where: { path: `/news/${slug}`, verdict: "PASS" }, select: { path: true } }),
    ]);
    return !story || newsKept(story, !!status);
  } catch { return true; }
}
