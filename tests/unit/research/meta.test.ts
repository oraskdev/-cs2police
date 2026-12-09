import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { researchTools } from "@/tools/groups/research.meta";
import { ALL_TOOLS, getTool } from "@/tools/registry";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const LIVE = ["cs2-sticker-catalog", "cs2-doppler-phase-checker", "hltv-rating-estimator", "cs2-community-server-browser", "cs2-wall-penetration-reference"];

describe("research tool metadata", () => {
  it("declares the six research tools with unique slug, title, description, h1 and name", () => {
    expect(researchTools.map((t) => t.slug)).toEqual([...LIVE, "cs2-case-hardened-pattern-database"]);
    for (const key of ["slug", "title", "description", "h1", "name"] as const) {
      const all = ALL_TOOLS.map((t) => t[key]);
      for (const t of researchTools) expect(all.filter((v) => v === t[key]).length, `${key} ${t[key]}`).toBe(1);
    }
    for (const t of researchTools) expect(getTool(t.slug)).toBeDefined();
  });

  for (const t of researchTools.filter((x) => x.status === "live")) {
    it(`${t.slug} meets the quality bar`, () => {
      expect(t.title.length, `title ${t.title.length}`).toBeGreaterThanOrEqual(45);
      expect(t.title.length, `title ${t.title.length}`).toBeLessThanOrEqual(60);
      expect(t.description.length, `description ${t.description.length}`).toBeGreaterThanOrEqual(120);
      expect(t.description.length, `description ${t.description.length}`).toBeLessThanOrEqual(160);
      expect(t.blurb.length, `blurb ${t.blurb.length}`).toBeLessThanOrEqual(90);
      expect(t.title).not.toMatch(/CS2Police/i);
      expect(t.howTo.length).toBeGreaterThanOrEqual(3);
      expect(t.howTo.length).toBeLessThanOrEqual(5);
      expect(t.sections.length).toBeGreaterThanOrEqual(2);
      expect(t.sections.length).toBeLessThanOrEqual(4);
      expect(t.sections.some((s) => /methodolog|how the|where the/i.test(s.heading)), "methodology section").toBe(true);
      expect(words(t.sections.flatMap((s) => s.body).join(" ")), "section words").toBeGreaterThanOrEqual(250);
      expect(t.faq.length).toBeGreaterThanOrEqual(4);
      expect(t.faq.length).toBeLessThanOrEqual(6);
      expect(t.examples?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(t.sources.length).toBeGreaterThanOrEqual(1);
      for (const s of t.sources) expect(s.url).toMatch(/^https:\/\//);
      expect(t.dataDeps.length).toBeGreaterThanOrEqual(1);
      expect(t.related.length).toBeGreaterThanOrEqual(3);
      expect(t.related.length).toBeLessThanOrEqual(5);
      expect(t.related).not.toContain(t.slug);
      for (const r of t.related) expect(getTool(r)?.status, r).toBe("live");
      expect(t.updated).toBe("2026-12-09");
      expect(t.tests.length).toBeGreaterThanOrEqual(1);
      for (const f of t.tests) expect(existsSync(path.resolve(process.cwd(), f)), f).toBe(true);
      expect(JSON.stringify(t)).not.toMatch(/<\/?(a|b|i|p|br|strong|em)\b[^>]*>|\*\*|\]\(http/);
    });
  }

  it("labels the rating estimator as heuristic and unofficial", () => {
    const t = getTool("hltv-rating-estimator")!;
    expect(t.heuristic).toBe(true);
    expect(t.h1).toMatch(/unofficial/i);
    expect(t.summary).toMatch(/unofficial/i);
  });

  it("keeps the Case Hardened database unavailable with an honest reason", () => {
    const t = getTool("cs2-case-hardened-pattern-database")!;
    expect(t.status).toBe("unavailable");
    expect(t.unavailableReason).toMatch(/licen/i);
    expect(t.related).toEqual([]);
  });

  it("registers a component for every live slug and none for the unavailable one", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/tools/groups/research.components.ts"), "utf8");
    for (const s of LIVE) expect(src.includes(`"${s}"`), s).toBe(true);
    expect(src.includes("cs2-case-hardened-pattern-database")).toBe(false);
  });
});
