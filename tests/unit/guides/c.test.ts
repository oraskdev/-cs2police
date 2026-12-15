import { describe, expect, it } from "vitest";
import { GUIDES_C } from "@/content/guides/c";
import { GUIDES } from "@/content/guides";
import { LIVE_TOOLS } from "@/tools/registry";

// Cluster C: troubleshooting and config guides added 2026-12-09.
// Same editorial rules as cluster B, plus a 58-character title cap so that
// "<title> | CS2Police" stays within the 70-character crawl limit.

const TOOL_SLUGS = new Set(LIVE_TOOLS.map((t) => t.slug));
const GUIDE_SLUGS = new Set(GUIDES.map((g) => g.slug));
const STATIC_PAGES = new Set(["/commands", "/maps", "/weapons", "/lineups", "/guides"]);
const CATEGORIES = new Set(["settings", "optimization", "gameplay", "troubleshooting"]);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const unique = (xs: string[]) => new Set(xs).size === xs.length;

describe("GUIDES_C", () => {
  it("adds at least 20 guides", () => {
    expect(GUIDES_C.length).toBeGreaterThanOrEqual(20);
  });

  it("has slugs, titles and descriptions that are unique across every guide", () => {
    expect(unique(GUIDES.map((g) => g.slug))).toBe(true);
    expect(unique(GUIDES.map((g) => g.title))).toBe(true);
    expect(unique(GUIDES.map((g) => g.description))).toBe(true);
  });

  it("is registered in GUIDES", () => {
    for (const g of GUIDES_C) expect(GUIDE_SLUGS.has(g.slug), g.slug).toBe(true);
  });

  describe.each(GUIDES_C.map((g) => [g.slug, g] as const))("%s", (_slug, g) => {
    it("has a URL-safe slug, a 40-58 character title and a 110-165 character description", () => {
      expect(g.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(g.title.length).toBeGreaterThanOrEqual(40);
      expect(g.title.length).toBeLessThanOrEqual(58);
      expect(g.description.length).toBeGreaterThanOrEqual(110);
      expect(g.description.length).toBeLessThanOrEqual(165);
    });

    it("has a valid category, summary and dates", () => {
      expect(CATEGORIES.has(g.category)).toBe(true);
      expect(g.summary.length).toBeGreaterThan(80);
      expect(g.published).toBe("2026-12-09");
      expect(g.updated).toBe(g.slug === "how-to-play-cs2-workshop-maps" ? "2026-12-15" : "2026-12-09");
    });

    it("has a body of at least 550 words with sections, no H1 and no HTML", () => {
      expect(words(g.body)).toBeGreaterThanOrEqual(550);
      expect(g.body).not.toMatch(/^#\s/m);
      expect(g.body).not.toContain("<");
      expect(g.body).toMatch(/^## /m);
    });

    it("cites at least two distinct https sources", () => {
      expect(g.sources.length).toBeGreaterThanOrEqual(2);
      for (const s of g.sources) {
        expect(s.label.length).toBeGreaterThan(5);
        expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
      }
      expect(unique(g.sources.map((s) => s.url))).toBe(true);
    });

    it("has 3-4 FAQ entries, 2-4 live related tools and 2-3 existing related guides", () => {
      expect(g.faq?.length ?? 0).toBeGreaterThanOrEqual(3);
      expect(g.faq?.length ?? 0).toBeLessThanOrEqual(4);
      expect(g.relatedTools.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedTools.length).toBeLessThanOrEqual(4);
      for (const t of g.relatedTools) expect(TOOL_SLUGS.has(t), t).toBe(true);
      expect(g.relatedGuides.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedGuides.length).toBeLessThanOrEqual(3);
      for (const r of g.relatedGuides) {
        expect(GUIDE_SLUGS.has(r), r).toBe(true);
        expect(r).not.toBe(g.slug);
      }
    });

    it("uses only root-relative internal links that point at known pages", () => {
      for (const m of g.body.matchAll(/\]\(([^)]+)\)/g)) {
        const href = m[1];
        expect(href.startsWith("/"), `${g.slug}: ${href}`).toBe(true);
        if (href.startsWith("/guides/")) expect(GUIDE_SLUGS.has(href.slice(8)), href).toBe(true);
        else if (!STATIC_PAGES.has(href)) expect(TOOL_SLUGS.has(href.slice(1)), href).toBe(true);
      }
    });
  });
});
