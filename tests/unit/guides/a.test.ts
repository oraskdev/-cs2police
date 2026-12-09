import { describe, expect, it } from "vitest";
import { GUIDES_A } from "@/content/guides/a";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const unique = (xs: string[]) => new Set(xs).size === xs.length;

describe("GUIDES_A", () => {
  it("has 18 guides with unique slugs, titles and descriptions", () => {
    expect(GUIDES_A).toHaveLength(18);
    expect(unique(GUIDES_A.map((g) => g.slug))).toBe(true);
    expect(unique(GUIDES_A.map((g) => g.title))).toBe(true);
    expect(unique(GUIDES_A.map((g) => g.description))).toBe(true);
  });

  const slugs = new Set(GUIDES_A.map((g) => g.slug));

  describe.each(GUIDES_A.map((g) => [g.slug, g] as const))("%s", (_slug, g) => {
    it("has a well-formed slug, category and dates", () => {
      expect(g.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(["reporting", "account", "troubleshooting"]).toContain(g.category);
      expect(g.published).toBe("2026-12-06");
      // Edited guides carry a later "updated" date; it may never precede publication.
      expect(g.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(g.updated >= g.published).toBe(true);
    });

    it("has title, description and summary within limits", () => {
      expect(g.title.length).toBeGreaterThanOrEqual(40);
      expect(g.title.length).toBeLessThanOrEqual(65);
      expect(g.description.length).toBeGreaterThanOrEqual(110);
      expect(g.description.length).toBeLessThanOrEqual(165);
      expect(words(g.summary)).toBeGreaterThanOrEqual(20);
    });

    it("has a body of at least 550 words with no H1 and no HTML", () => {
      expect(words(g.body)).toBeGreaterThanOrEqual(550);
      expect(g.body).not.toMatch(/^#\s/m);
      expect(g.body).toMatch(/^## /m);
      expect(g.body).not.toMatch(/<\/?[a-zA-Z!]/);
      expect(g.body).not.toContain("<");
    });

    it("has at least two https sources", () => {
      expect(g.sources.length).toBeGreaterThanOrEqual(2);
      for (const s of g.sources) {
        expect(s.label.length).toBeGreaterThan(5);
        expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
      }
      expect(unique(g.sources.map((s) => s.url))).toBe(true);
    });

    it("has 3-4 FAQ entries with real answers", () => {
      expect(g.faq?.length).toBeGreaterThanOrEqual(3);
      expect(g.faq?.length).toBeLessThanOrEqual(4);
      for (const f of g.faq ?? []) {
        expect(f.q.trim().endsWith("?")).toBe(true);
        expect(words(f.a)).toBeGreaterThanOrEqual(8);
      }
    });

    it("links only to related guides that exist and are not itself", () => {
      expect(g.relatedGuides.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedGuides.length).toBeLessThanOrEqual(3);
      for (const r of g.relatedGuides) {
        expect(slugs.has(r)).toBe(true);
        expect(r).not.toBe(g.slug);
      }
      expect(g.relatedTools.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedTools.length).toBeLessThanOrEqual(4);
    });

    it("only links in-body to /guides slugs that exist in this set", () => {
      for (const m of g.body.matchAll(/\]\(\/guides\/([a-z0-9-]+)\)/g)) {
        expect(slugs.has(m[1]), `/guides/${m[1]}`).toBe(true);
      }
      for (const m of g.body.matchAll(/\]\(([^)]+)\)/g)) {
        expect(m[1].startsWith("/"), m[1]).toBe(true);
      }
    });
  });
});
