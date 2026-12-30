import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { clearReviewCache, manifestStatus, reviewStatus, reviewedLocales, setReviewStatus } from "@/lib/i18n-review";
import { localizedMeta, withAlternates } from "@/lib/i18n-seo";
import { markTranslation, translationOverview } from "@/lib/admin/translations";
import { sitemapUrls } from "@/lib/sitemap";
import { GOOGLE_SECTIONS } from "@/lib/google-focus";
import * as catalog from "@/i18n/content";
import { PREFIXED_LOCALES } from "@/i18n/config";
import { LOCALIZED_PATHS } from "@/i18n/pages";
import { pageMeta } from "@/lib/seo";

const O = "http://localhost:3000";
const actor = { id: "t-i18n-actor", name: "Translation tester", log: vi.fn(async () => {}) };

async function clean() {
  await db.translationReview.deleteMany();
  clearReviewCache();
}

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try { await p; return "no-error"; } catch (e) { if (e instanceof HttpError) return e.code; throw e; }
}

function simulateMissingSpanishPage(path: string) {
  const hasPage = catalog.hasPage;
  vi.spyOn(catalog, "hasPage").mockImplementation((locale, route) =>
    (locale !== "es" || route !== path) && hasPage(locale, route));
}

afterEach(() => vi.restoreAllMocks());
beforeAll(clean);
beforeEach(clean);
afterAll(async () => { await clean(); await db.$disconnect(); });

describe("review status", () => {
  it("unapproved translations remain marked as machine translations", () => {
    expect(manifestStatus("tr", "/")).toBe("machine");
    expect(manifestStatus("ar", "/report-now")).toBe("machine");
  });

  it("a database row overrides the manifest", async () => {
    expect(await reviewStatus("tr", "/report-now")).toBe("machine");
    await setReviewStatus({ locale: "tr", path: "/report-now", status: "reviewed", reviewerId: actor.id, reviewerName: actor.name });
    expect(await reviewStatus("tr", "/report-now")).toBe("reviewed");
    expect(await reviewedLocales("/report-now")).toEqual(["tr"]);
  });

  it("a reviewed row for a page that has no translation is ignored", async () => {
    simulateMissingSpanishPage("/guides/how-to-report-a-cheater-in-cs2");
    await db.translationReview.create({ data: { locale: "es", path: "/guides/how-to-report-a-cheater-in-cs2", status: "reviewed" } });
    clearReviewCache();
    expect(await reviewedLocales("/guides/how-to-report-a-cheater-in-cs2")).toEqual([]);
  });
});

describe("translations hidden from Google", () => {
  it("a reviewed page stays open to other search engines but leaves the sitemap and hreflang", async () => {
    expect(GOOGLE_SECTIONS.translations).toBe(false);
    await setReviewStatus({ locale: "tr", path: "/report-now", status: "reviewed", reviewerId: actor.id, reviewerName: actor.name });
    const m = await localizedMeta({ locale: "tr", path: "/report-now", title: "T", description: "D" });
    expect(m.robots).toMatchObject({ index: true, googleBot: { index: false, follow: true } });
    expect(m.alternates).toEqual({ canonical: `${O}/tr/report-now` });
    expect(await sitemapUrls("languages")).toEqual([]);
    const en = pageMeta({ title: "T", description: "D", path: "/report-now" });
    expect(await withAlternates(en, "/report-now")).toBe(en);
  });
});

describe("sitemap and metadata follow review status", () => {
  const offered = GOOGLE_SECTIONS.translations;
  beforeAll(() => { GOOGLE_SECTIONS.translations = true; });
  afterAll(() => { GOOGLE_SECTIONS.translations = offered; });

  it("the languages sitemap lists only reviewed pages", async () => {
    const guideUrls = PREFIXED_LOCALES.map((locale) => `${O}/${locale}/guides/csgo-inventory-worth`);
    expect((await sitemapUrls("languages")).map((u) => u.loc).sort()).toEqual([...guideUrls].sort());
    await setReviewStatus({ locale: "tr", path: "/", status: "reviewed", reviewerId: actor.id, reviewerName: actor.name });
    await setReviewStatus({ locale: "tr", path: "/tools", status: "machine", reviewerId: actor.id, reviewerName: actor.name });
    const urls = (await sitemapUrls("languages")).map((u) => u.loc);
    expect(urls.sort()).toEqual([...guideUrls, `${O}/tr`].sort());
  });

  it("reviewed pages are indexable with hreflang; machine pages are noindex without hreflang", async () => {
    await setReviewStatus({ locale: "tr", path: "/report-now", status: "reviewed", reviewerId: actor.id, reviewerName: actor.name });
    const reviewed = await localizedMeta({ locale: "tr", path: "/report-now", title: "T", description: "D" });
    expect(reviewed.robots).toMatchObject({ index: true });
    expect(reviewed.alternates?.languages).toEqual({ en: `${O}/report-now`, tr: `${O}/tr/report-now`, "x-default": `${O}/report-now` });
    const machine = await localizedMeta({ locale: "es", path: "/report-now", title: "T", description: "D" });
    expect(machine.robots).toEqual({ index: false, follow: true });
    expect(machine.alternates).toEqual({ canonical: `${O}/es/report-now` });
  });

  it("English pages keep their canonical and gain hreflang only for reviewed translations", async () => {
    const meta = pageMeta({ title: "T", description: "D", path: "/report-now" });
    expect(await withAlternates(meta, "/report-now")).toBe(meta);
    await setReviewStatus({ locale: "tr", path: "/report-now", status: "reviewed", reviewerId: actor.id, reviewerName: actor.name });
    const after = await withAlternates(meta, "/report-now");
    expect(after.alternates?.canonical).toBe(`${O}/report-now`);
    expect(Object.keys(after.alternates?.languages ?? {})).toEqual(["en", "tr", "x-default"]);
  });

  it("the real English home page metadata is unchanged while nothing is reviewed", async () => {
    const mod = await import("@/app/(site)/page");
    const meta = await (mod.generateMetadata as () => Promise<{ alternates?: unknown }>)();
    expect(meta.alternates).toEqual({ canonical: O, languages: { en: O, "x-default": O } });
  });
});

describe("admin: mark translation", () => {
  it("validates locale and path", async () => {
    expect(await code(markTranslation({ locale: "xx", path: "/", status: "reviewed" }, actor))).toBe("bad_locale");
    expect(await code(markTranslation({ locale: "en", path: "/", status: "reviewed" }, actor))).toBe("bad_locale");
    expect(await code(markTranslation({ locale: "tr", path: "/admin", status: "reviewed" }, actor))).toBe("bad_path");
  });

  it("refuses to mark a page reviewed when no translation exists", async () => {
    simulateMissingSpanishPage("/edpi-calculator");
    expect(await code(markTranslation({ locale: "es", path: "/edpi-calculator", status: "reviewed" }, actor))).toBe("missing_translation");
    expect(await db.translationReview.count()).toBe(0);
  });

  it("marks a complete translation reviewed and back to machine, with an audit entry", async () => {
    actor.log.mockClear();
    const row = await markTranslation({ locale: "tr", path: "/vac-ban-checker", status: "reviewed", note: "Checked by a native speaker" }, actor);
    expect(row).toMatchObject({ locale: "tr", path: "/vac-ban-checker", status: "reviewed", reviewerName: "Translation tester" });
    expect(await reviewStatus("tr", "/vac-ban-checker")).toBe("reviewed");
    expect(actor.log).toHaveBeenCalledWith(expect.objectContaining({ action: "translation.review", subjectId: "tr:/vac-ban-checker", before: { status: "machine" } }));
    await markTranslation({ locale: "tr", path: "/vac-ban-checker", status: "machine" }, actor);
    expect(await reviewStatus("tr", "/vac-ban-checker")).toBe("machine");
  });

  it("the overview reports coverage per locale", async () => {
    const o = await translationOverview();
    const tr = o.locales.find((l) => l.locale === "tr");
    expect(tr).toMatchObject({ pages: LOCALIZED_PATHS.length, reviewed: 1 });
    const es = o.locales.find((l) => l.locale === "es");
    expect(es?.pages).toBeGreaterThan(0);
    expect(o.rows.find((r) => r.locale === "es" && r.path === "/edpi-calculator")).toMatchObject({ exists: true, status: "machine" });
  });
});
