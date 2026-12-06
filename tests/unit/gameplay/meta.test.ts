import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gameplayTools } from "@/tools/groups/gameplay.meta";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("gameplay tool metadata", () => {
  it("ships the eight tools with unique slugs, titles, descriptions and h1s", () => {
    expect(gameplayTools.map((t) => t.slug)).toEqual([
      "cs2-economy-calculator", "cs2-buy-round-planner", "cs2-round-timers", "cs2-float-calculator",
      "cs2-error-code-finder", "cs2-demo-metadata-parser", "cs2-demo-bookmarks", "cs2-gameplay-review",
    ]);
    for (const key of ["slug", "title", "description", "h1", "name"] as const) {
      expect(new Set(gameplayTools.map((t) => t[key])).size, key).toBe(gameplayTools.length);
    }
  });

  for (const t of gameplayTools) {
    it(`${t.slug} meets the quality bar`, () => {
      expect(t.title.length, `title ${t.title.length}`).toBeGreaterThanOrEqual(40);
      expect(t.title.length, `title ${t.title.length}`).toBeLessThanOrEqual(60);
      expect(t.description.length, `description ${t.description.length}`).toBeGreaterThanOrEqual(120);
      expect(t.description.length, `description ${t.description.length}`).toBeLessThanOrEqual(160);
      expect(t.blurb.length, `blurb ${t.blurb.length}`).toBeLessThanOrEqual(90);
      expect(t.title).not.toMatch(/CS2Police/i);
      expect(t.howTo.length).toBeGreaterThanOrEqual(3);
      expect(t.howTo.length).toBeLessThanOrEqual(5);
      expect(t.sections.length).toBeGreaterThanOrEqual(2);
      expect(words(t.sections.flatMap((s) => s.body).join(" ")), "section words").toBeGreaterThanOrEqual(250);
      expect(t.faq.length).toBeGreaterThanOrEqual(3);
      expect(t.faq.length).toBeLessThanOrEqual(5);
      expect(t.examples?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(t.sources.length).toBeGreaterThanOrEqual(1);
      for (const s of t.sources) expect(s.url).toMatch(/^https:\/\//);
      expect(t.related.length).toBeGreaterThanOrEqual(3);
      expect(t.related.length).toBeLessThanOrEqual(5);
      expect(t.related).not.toContain(t.slug);
      expect(t.updated).toBe("2026-12-06");
      expect(t.status).toBe("live");
      expect(t.category).toBe(t.slug === "cs2-float-calculator" ? "economy" : "gameplay");
      for (const f of t.tests) expect(existsSync(path.resolve(process.cwd(), f)), f).toBe(true);
      // plain strings only
      const all = JSON.stringify(t);
      expect(all).not.toMatch(/<\/?(a|b|i|p|br|strong|em)\b[^>]*>|\*\*|\]\(http/);
    });
  }

  it("flags heuristic tools correctly", () => {
    const by = Object.fromEntries(gameplayTools.map((t) => [t.slug, t.heuristic]));
    expect(by["cs2-gameplay-review"]).toBe(true);
    expect(by["cs2-demo-metadata-parser"]).toBe(false);
  });

  it("registers a component for every slug", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/tools/groups/gameplay.components.ts"), "utf8");
    for (const t of gameplayTools) expect(src.includes(`"${t.slug}"`), t.slug).toBe(true);
  });
});
