import { describe, expect, it } from "vitest";
import { practiceTools } from "@/tools/groups/practice.meta";

const words = (s: string) => s.trim().split(/\s+/).length;

describe("practice tool metadata meets the quality bar", () => {
  it("ships five unique live tools", () => {
    expect(practiceTools.map((t) => t.slug)).toEqual(["reaction-time-test", "cs2-aim-trainer", "aim-accuracy-tracker", "cs2-map-callouts", "cs2-callout-trainer"]);
    for (const key of ["title", "description", "h1"] as const) expect(new Set(practiceTools.map((t) => t[key])).size).toBe(practiceTools.length);
  });

  for (const t of practiceTools) {
    it(`${t.slug} is complete`, () => {
      expect(t.status).toBe("live");
      expect(t.category).toBe("gameplay");
      expect(t.title.length, `title ${t.title.length}`).toBeGreaterThanOrEqual(40);
      expect(t.title.length, `title ${t.title.length}`).toBeLessThanOrEqual(60);
      expect(t.description.length, `description ${t.description.length}`).toBeGreaterThanOrEqual(120);
      expect(t.description.length, `description ${t.description.length}`).toBeLessThanOrEqual(160);
      expect(t.blurb.length).toBeLessThanOrEqual(90);
      expect(t.howTo.length).toBeGreaterThanOrEqual(3);
      expect(t.howTo.length).toBeLessThanOrEqual(5);
      expect(t.sections.length).toBeGreaterThanOrEqual(2);
      expect(t.sections.reduce((n, s) => n + s.body.reduce((m, p) => m + words(p), 0), 0)).toBeGreaterThanOrEqual(250);
      expect(t.faq.length).toBeGreaterThanOrEqual(3);
      expect(t.faq.length).toBeLessThanOrEqual(5);
      expect(t.sources.length).toBeGreaterThanOrEqual(1);
      expect(t.related.length).toBeGreaterThanOrEqual(3);
      expect(t.related.length).toBeLessThanOrEqual(5);
      expect(t.related).not.toContain(t.slug);
      expect(t.tests.length).toBeGreaterThanOrEqual(1);
      expect(t.updated).toBe("2026-12-06");
      const text = JSON.stringify(t);
      expect(text).not.toMatch(/<[a-z]+[ >]|\*\*|\]\(/);
    });
  }
});
