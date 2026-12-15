import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { auditTools } from "@/lib/admin/content";
import { detailTitle, pageMeta } from "@/lib/seo";
import { neighbours } from "@/lib/neighbours";
import { LIVE_TOOLS, relatedTools } from "@/tools/registry";
import { newsImage } from "@/lib/news-media";
import { PREFIXED_LOCALES } from "@/i18n/config";
import { hasPage, pageContent } from "@/i18n/content";
import { newsSource } from "@/i18n/sources";
import { evidence } from "@/lib/fair-play";
import review from "@/i18n/review.json";
import edition from "../../../content/news/2026-12-15-fair-play.json";

it("gives each public tool at least three visible recommendations from other tool pages", () => {
  const sources = LIVE_TOOLS.filter((t) => t.slug !== "report-cs2-player");
  const edges = sources.map((t) => new Set(relatedTools(t).map((r) => r.slug)));
  for (const t of sources) expect(edges.filter((links) => links.has(t.slug)).length, t.slug).toBeGreaterThanOrEqual(3);
  const audit = auditTools();
  expect(audit.issues).toEqual([]);
  expect(audit.inbound).toEqual([]);
});

it("preserves item identity and suppresses only the brand when space runs out", () => {
  const name = "chopper (Glitter) | Antwerp 2022";
  const title = detailTitle(name, " – CS2 Sticker Price & Details", " – CS2 Sticker");
  expect(title.startsWith(name)).toBe(true);
  expect(title.length).toBeLessThanOrEqual(65);
  expect(pageMeta({ path: "/stickers/test", title, description: "Test" }).title).toEqual({ absolute: title });
  const longer = name.repeat(3);
  expect(detailTitle(longer, " – CS2")).toBe(longer);
});

it("links both directions and wraps without repeats or self-links", () => {
  const atA = (v: string) => v === "A";
  expect(neighbours(["A"], atA)).toEqual([]);
  expect(neighbours(["A","B"], atA)).toEqual(["B"]);
  expect(neighbours(["A","B","C","D"], atA)).toEqual(["B","D"]);
  expect(neighbours(["B","C"], atA)).toEqual([]);
});

it("keeps vendor screenshots attributed, cross-linked and separate from generated artwork", () => {
  for (const article of edition) {
    const source = evidence(article.slug)!;
    expect(article.body).toContain(source.domain);
    expect(newsSource(article.slug)?.body).toBe(article.body);
    expect(evidence(source.related)?.related).toBe(article.slug);
    expect(existsSync("public" + newsImage(article.slug))).toBe(true);
    for (const key of [source.pricing, source.note]) expect(existsSync("public/news-evidence/" + key + ".png")).toBe(true);
  }
});

it("provides both fair-play analyses with the original advertised prices in every language", () => {
  for (const article of edition) {
    const path = "/news/" + article.slug;
    const source = newsSource(article.slug)!;
    const prices = new Set(source.body.match(/\d+\.\d{2}/g));
    for (const locale of PREFIXED_LOCALES) {
      expect(hasPage(locale, path), locale + path).toBe(true);
      const text = pageContent(locale, path, source);
      for (const key of ["title", "description", "body"] as const) {
        expect(text[key].trim()).not.toBe("");
        expect(text[key]).not.toBe(source[key]);
      }
      expect(text.body).toContain(evidence(article.slug)!.domain);
      const amounts = text.body.replaceAll(",", ".").match(/\d+\.\d{2}/g);
      expect(new Set(amounts), locale + path).toEqual(prices);
      expect(["machine", "reviewed"]).toContain((review[locale] as Record<string, string>)[path]);
    }
  }
});
