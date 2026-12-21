import { readyNews, activeEditorialReviews } from "./news-translations";
/**
 * Translation review status (spec section 30).
 *
 * The source of truth is the TranslationReview table, so staff can approve a translation in production without a
 * deploy; src/i18n/review.json is the committed fallback (and what is used when the database is unreachable, e.g.
 * during a build). Only "reviewed" pages are indexable, listed in the languages sitemap and part of hreflang clusters.
 */
import { db } from "./db";
import manifest from "@/i18n/review.json";
import { PREFIXED_LOCALES, isPrefixedLocale, type PrefixedLocale } from "@/i18n/config";
import { LOCALIZED_PATHS } from "@/i18n/pages";
import { hasPage } from "@/i18n/content";

export const REVIEW_STATUSES = ["machine", "reviewed"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type ReviewEntry = { automated?: boolean; status: ReviewStatus; source: "database" | "manifest"; note?: string | null; reviewerName?: string | null; updatedAt?: Date | null };

const key = (locale: string, path: string) => `${locale} ${path}`;

/** Manifest status (defaults to machine for anything not listed). */
export function manifestStatus(locale: string, path: string): ReviewStatus {
  const m = (manifest as unknown as Record<string, Record<string, string> | string>)[locale];
  return typeof m === "object" && m[path] === "reviewed" ? "reviewed" : "machine";
}

let cache: { at: number; map: Map<string, ReviewEntry> } | null = null;
const TTL = 30_000;

export function clearReviewCache() {
  cache = null;
}

/** Status of every (locale, path) pair, database rows taking precedence over the manifest. */
export async function reviewMap(): Promise<Map<string, ReviewEntry>> {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  const map = new Map<string, ReviewEntry>();
  for (const l of PREFIXED_LOCALES) for (const p of LOCALIZED_PATHS) map.set(key(l, p), { status: manifestStatus(l, p), source: "manifest" });
  const rows = await db.translationReview.findMany().catch(() => null);
  // Never infer editorial clearance if we could not read staff overrides.
  if (rows) {
    for (const r of await activeEditorialReviews().catch(() => { console.warn("Editorial decisions unavailable"); return []; })) {
      const path = "/news/" + r.slug;
      const id = key(r.locale, path);
      if (map.get(id)?.status === "reviewed") continue;
      map.set(id, { status: "reviewed", automated: true, source: "database", reviewerName: "Automated editorial review",
        note: r.note, updatedAt: r.reviewedAt });
    }
  }
  const dynamic = (rows ?? []).filter(r => r.path.startsWith("/news/") && isPrefixedLocale(r.locale) && !hasPage(r.locale, r.path));
  const ready = new Map((await readyNews(undefined, dynamic.map(r => r.path.slice(6))).catch(() => []))
    .map(r => [key(r.locale, "/news/" + r.slug), r.readyAt]));
  for (const r of rows ?? []) {
    const generated = ready.get(key(r.locale, r.path));
    if (r.status !== "reviewed" && map.get(key(r.locale, r.path))?.automated) {
      map.set(key(r.locale, r.path), { status: "machine", source: "database", note: r.note, reviewerName: r.reviewerName, updatedAt: r.updatedAt });
      continue;
    }
    if (!isPrefixedLocale(r.locale) || (!hasPage(r.locale, r.path) && (!generated || generated > r.updatedAt))) continue;
    map.set(key(r.locale, r.path), { status: r.status === "reviewed" ? "reviewed" : "machine", source: "database", note: r.note, reviewerName: r.reviewerName, updatedAt: r.updatedAt });
  }
  // A failed read is not cached for long, so a database blip does not hide approvals for 30 seconds.
  cache = { at: rows ? Date.now() : Date.now() - TTL + 2_000, map };
  return map;
}

export async function reviewEntry(locale: PrefixedLocale, path: string) {
  return (await reviewMap()).get(key(locale, path));
}

export async function reviewStatus(locale: PrefixedLocale, path: string): Promise<ReviewStatus> {
  return (await reviewMap()).get(key(locale, path))?.status ?? "machine";
}

/** Locales in which this English page has a reviewed (indexable) translation that exists. */
export async function reviewedLocales(path: string): Promise<PrefixedLocale[]> {
  const map = await reviewMap();
  return PREFIXED_LOCALES.filter((l) => map.get(key(l, path))?.status === "reviewed" && (hasPage(l, path) || path.startsWith("/news/")));
}

/** Every reviewed (locale, path) pair: the languages sitemap and llms.txt. */
export async function reviewedPages(): Promise<{ locale: PrefixedLocale; path: string; updatedAt: Date | null }[]> {
  const map = await reviewMap();
  const dynamic = Array.from(map.entries()).flatMap(([id, entry]) => {
    const [locale, path] = id.split(" ");
    if (entry.status !== "reviewed" || !isPrefixedLocale(locale) || !path?.startsWith("/news/") || hasPage(locale, path)) return [];
    return [{ locale, path, updatedAt: entry.updatedAt ?? null }];
  });
  return dynamic.concat(PREFIXED_LOCALES.flatMap((locale) => LOCALIZED_PATHS.filter((p) => map.get(key(locale, p))?.status === "reviewed" && hasPage(locale, p)).map((path) => ({ locale, path, updatedAt: map.get(key(locale, path))?.updatedAt ?? null }))));
}

/** Persist a status change (admin). Callers check permissions and revalidate affected paths. */
export async function setReviewStatus(input: { locale: PrefixedLocale; path: string; status: ReviewStatus; note?: string | null; reviewerId: string; reviewerName: string }) {
  const data = { status: input.status, note: input.note ?? null, reviewerId: input.reviewerId, reviewerName: input.reviewerName };
  const row = await db.translationReview.upsert({ where: { locale_path: { locale: input.locale, path: input.path } }, create: { locale: input.locale, path: input.path, ...data }, update: data });
  clearReviewCache();
  return row;
}
