import { readyNews } from "../news-translations";
/**
 * Admin view and actions for translations (spec section 30): coverage per locale and page, review status, and
 * marking a translation reviewed (indexable) or back to machine (noindex). Permissions are checked by the route.
 */
import { z } from "zod";
import { HttpError } from "@/lib/session";
import type { AuditInput } from "@/lib/audit";
import { LOCALE_INFO, PREFIXED_LOCALES, isPrefixedLocale, type PrefixedLocale } from "@/i18n/config";
import { LOCALIZED_PATHS, isLocalizedPath, localizedPath } from "@/i18n/pages";
import { hasPage, pageCoverage } from "@/i18n/content";
import { percent } from "@/i18n/overlay";
import { MESSAGES } from "@/i18n/messages";
import { manifestStatus, reviewMap, setReviewStatus, type ReviewStatus } from "@/lib/i18n-review";

export type TranslationRow = {
  locale: PrefixedLocale;
  path: string;
  url: string;
  exists: boolean;
  coverage: number | null;
  missing: string[];
  status: ReviewStatus;
  source: "database" | "manifest";
  manifest: ReviewStatus;
  reviewerName: string | null;
  updatedAt: Date | null;
  note: string | null;
};

export async function translationOverview() {
  const map = await reviewMap();
  const live = await readyNews();
  const generated = new Set(live.map(t => t.locale + " /news/" + t.slug));
  const paths = [...new Set([...LOCALIZED_PATHS, ...live.map(t => "/news/" + t.slug)])];
  const enKeys = Object.keys(MESSAGES.en);
  const rows: TranslationRow[] = PREFIXED_LOCALES.flatMap((locale) =>
    paths.map((path) => {
      const ready = generated.has(locale + " " + path);
      const cov = pageCoverage(locale, path);
      const e = map.get(`${locale} ${path}`);
      return {
        locale, path, url: localizedPath(locale, path), exists: ready || hasPage(locale, path),
        coverage: ready ? 100 : cov ? percent(cov) : null, missing: cov?.missing.slice(0, 8) ?? [],
        status: e?.status ?? "machine", source: e?.source ?? "manifest", manifest: manifestStatus(locale, path),
        reviewerName: e?.reviewerName ?? null, updatedAt: e?.updatedAt ?? null, note: e?.note ?? null,
      };
    }),
  );
  const locales = PREFIXED_LOCALES.map((locale) => {
    const mine = rows.filter((r) => r.locale === locale);
    const msgs = MESSAGES[locale];
    return {
      locale, name: LOCALE_INFO[locale].english, native: LOCALE_INFO[locale].native, dir: LOCALE_INFO[locale].dir,
      pages: mine.filter((r) => r.exists).length, total: mine.length,
      reviewed: mine.filter((r) => r.exists && r.status === "reviewed").length,
      messages: enKeys.length ? Math.floor((enKeys.filter((k) => typeof msgs[k] === "string" && msgs[k].trim() !== "").length / enKeys.length) * 100) : 100,
    };
  });
  return { rows, locales };
}

export const MarkSchema = z.object({
  locale: z.string(),
  path: z.string().max(200),
  status: z.enum(["machine", "reviewed"]),
  note: z.string().max(500).optional().nullable(),
});

type Actor = { id: string; name: string; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void> };

/** Change a page's review status. Only an existing, fully translated page can be marked reviewed. */
export async function markTranslation(input: z.infer<typeof MarkSchema>, actor: Actor) {
  if (!isPrefixedLocale(input.locale)) throw new HttpError(400, "Unknown locale.", "bad_locale");
  const ready = input.path.startsWith("/news/") && (await readyNews(input.locale, [input.path.slice(6)])).length > 0;
  if (!ready && !isLocalizedPath(input.path)) throw new HttpError(400, "That page is not part of the localized set.", "bad_path");
  const locale = input.locale;
  if (!ready && input.status === "reviewed") {
    if (!hasPage(locale, input.path)) throw new HttpError(409, "There is no translation of this page to review yet.", "missing_translation");
    const cov = pageCoverage(locale, input.path);
    if (!cov || cov.translated < cov.total) throw new HttpError(409, `The translation is incomplete (${cov ? percent(cov) : 0}% translated). Complete it before marking it reviewed.`, "incomplete_translation");
  }
  const before = (await reviewMap()).get(`${locale} ${input.path}`)?.status ?? "machine";
  const row = await setReviewStatus({ locale, path: input.path, status: input.status, note: input.note ?? null, reviewerId: actor.id, reviewerName: actor.name });
  await actor.log({ action: "translation.review", subjectType: "TranslationReview", subjectId: `${locale}:${input.path}`, before: { status: before }, after: { status: input.status, note: input.note ?? null } });
  return row;
}
