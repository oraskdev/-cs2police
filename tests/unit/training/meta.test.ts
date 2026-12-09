import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { trainingTools } from "@/tools/groups/training.meta";
import { trainingComponents } from "@/tools/groups/training.components";
import { ALL_TOOLS, getTool } from "@/tools/registry";

const words = (s: string) => s.trim().split(/\s+/).length;

describe("training academy tool metadata", () => {
  it("ships five unique tools with components, all registered", () => {
    expect(trainingTools.map((t) => t.slug)).toEqual(["cs2-recoil-control-trainer", "cs2-spray-pattern-trainer", "cs2-smoke-lineup-trainer", "cs2-flashbang-lineup-trainer", "cs2-grenade-lineup-finder"]);
    for (const t of trainingTools) { expect(getTool(t.slug)).toBeTruthy(); expect(trainingComponents[t.slug]).toBeTruthy(); }
    for (const key of ["title", "description", "h1"] as const) {
      const all = ALL_TOOLS.map((t) => t[key]);
      for (const t of trainingTools) expect(all.filter((v) => v === t[key])).toHaveLength(1);
    }
  });

  for (const t of trainingTools) {
    it(`${t.slug} meets the quality bar`, () => {
      expect(t.status).toBe("live");
      expect(t.title.length, t.title).toBeGreaterThanOrEqual(45);
      expect(t.title.length, t.title).toBeLessThanOrEqual(60);
      expect(t.description.length, t.description).toBeGreaterThanOrEqual(120);
      expect(t.description.length, t.description).toBeLessThanOrEqual(160);
      expect(t.blurb.length).toBeLessThanOrEqual(90);
      expect(t.howTo.length).toBeGreaterThanOrEqual(3);
      expect(t.sections.length).toBeGreaterThanOrEqual(2);
      expect(t.sections.some((s) => /method|how .* (work|measured|scored)|source/i.test(s.heading))).toBe(true);
      expect(t.sections.reduce((n, s) => n + s.body.reduce((m, p) => m + words(p), 0), 0)).toBeGreaterThanOrEqual(250);
      expect(t.examples?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(t.faq.length).toBeGreaterThanOrEqual(4);
      expect(t.faq.length).toBeLessThanOrEqual(6);
      expect(t.sources.length).toBeGreaterThanOrEqual(1);
      expect(t.dataDeps[0]).toBe("None — runs in your browser");
      expect(t.updated).toBe("2026-12-09");
      expect(t.related.length).toBeGreaterThanOrEqual(3);
      expect(t.related).not.toContain(t.slug);
      for (const r of t.related) expect(getTool(r), r).toBeTruthy();
      for (const f of t.tests) expect(existsSync(f), f).toBe(true);
      expect(JSON.stringify(t)).not.toMatch(/<[a-z]+[ >]|\*\*|\]\(/);
    });
  }

  it("recoil tools never claim exact in-game patterns", () => {
    for (const t of trainingTools.slice(0, 2)) {
      expect(t.summary).toMatch(/illustrative/i);
      expect(JSON.stringify(t)).toMatch(/not the exact in-game spray/i);
    }
  });
});
