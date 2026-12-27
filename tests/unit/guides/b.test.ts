import { describe, expect, it } from "vitest";
import { GUIDES_B } from "@/content/guides/b";

const EXPECTED_SLUGS = [
  "best-cs2-settings-for-fps",
  "cs2-video-settings-explained",
  "how-to-create-a-cs2-autoexec",
  "cs2-crosshair-settings-guide",
  "how-to-choose-your-cs2-sensitivity",
  "cs2-stretched-resolution-guide",
  "cs2-audio-settings-guide",
  "cs2-launch-options-that-still-work",
  "nvidia-reflex-and-amd-anti-lag-in-cs2",
  "how-to-show-fps-and-network-stats-in-cs2",
  "cs2-sub-tick-explained",
  "cs2-economy-guide",
  "cs2-premier-mode-and-cs-rating-explained",
  "cs2-ranks-explained",
  "how-to-practice-in-cs2",
  "cs2-utility-basics",
  "cs2-map-callouts-how-to-learn-them",
  "how-to-review-your-own-cs2-demos",
];

const TOOL_SLUGS = new Set([
  "cs2-crosshair-generator", "cs2-crosshair-code-decoder", "cs2-sensitivity-converter", "edpi-calculator",
  "cm-360-calculator", "mouse-dpi-converter", "cs2-zoom-sensitivity-calculator", "cs2-resolution-calculator",
  "cs2-stretched-resolution-calculator", "cs2-frame-time-calculator", "cs2-viewmodel-generator",
  "cs2-autoexec-generator", "cs2-keybind-generator", "cs2-buy-binds-generator", "cs2-practice-config-generator",
  "cs2-launch-options", "cs2-radar-settings", "cs2-audio-settings", "cs2-fps-optimizer",
  "cs2-hardware-settings-advisor", "cs2-config-diff", "cs2-console-commands", "cs2-economy-calculator",
  "cs2-buy-round-planner", "cs2-round-timers", "cs2-demo-bookmarks", "cs2-gameplay-review", "reaction-time-test",
  "cs2-aim-trainer", "aim-accuracy-tracker", "cs2-map-callouts", "cs2-callout-trainer",
]);

const CATEGORIES = new Set(["settings", "optimization", "gameplay"]);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const unique = (xs: string[]) => new Set(xs).size === xs.length;

describe("GUIDES_B", () => {
  it("contains the 18 planned guides", () => {
    expect(GUIDES_B.map((g) => g.slug).sort()).toEqual([...EXPECTED_SLUGS].sort());
  });

  it("has unique slugs, titles and descriptions", () => {
    expect(unique(GUIDES_B.map((g) => g.slug))).toBe(true);
    expect(unique(GUIDES_B.map((g) => g.title))).toBe(true);
    expect(unique(GUIDES_B.map((g) => g.description))).toBe(true);
  });

  it("only links related guides that exist in GUIDES_B", () => {
    const slugs = new Set(GUIDES_B.map((g) => g.slug));
    for (const g of GUIDES_B) {
      for (const rel of g.relatedGuides) {
        expect(slugs.has(rel), `${g.slug} -> ${rel}`).toBe(true);
        expect(rel, `${g.slug} links to itself`).not.toBe(g.slug);
      }
    }
  });

  describe.each(GUIDES_B.map((g) => [g.slug, g] as const))("%s", (_slug, g) => {
    it("has a title of 40-65 characters and a description of 110-165", () => {
      expect(g.title.length).toBeGreaterThanOrEqual(40);
      expect(g.title.length).toBeLessThanOrEqual(65);
      expect(g.description.length).toBeGreaterThanOrEqual(110);
      expect(g.description.length).toBeLessThanOrEqual(165);
    });

    it("has a valid category, summary and dates", () => {
      expect(CATEGORIES.has(g.category)).toBe(true);
      expect(g.summary.length).toBeGreaterThan(80);
      expect(g.published).toBe("2026-12-06");
      expect(g.updated).toBe(g.slug === "nvidia-reflex-and-amd-anti-lag-in-cs2" ? "2026-12-27" :
        ["cs2-video-settings-explained", "cs2-sub-tick-explained", "cs2-ranks-explained"].includes(g.slug) ? "2026-12-15" : "2026-12-06");
    });

    it("has a body of at least 550 words with no H1 and no HTML", () => {
      expect(words(g.body)).toBeGreaterThanOrEqual(550);
      expect(g.body).not.toMatch(/^#\s/m);
      expect(g.body).not.toContain("<");
      expect(g.body).toMatch(/^## /m);
    });

    it("has at least two sources with https URLs", () => {
      expect(g.sources.length).toBeGreaterThanOrEqual(2);
      for (const s of g.sources) {
        expect(s.label.length).toBeGreaterThan(5);
        expect(s.url).toMatch(/^https:\/\/[^\s]+$/);
      }
      expect(unique(g.sources.map((s) => s.url))).toBe(true);
    });

    it("has 3-4 FAQ entries, 2-4 known related tools and 2-3 related guides", () => {
      expect(g.faq?.length ?? 0).toBeGreaterThanOrEqual(3);
      expect(g.faq?.length ?? 0).toBeLessThanOrEqual(4);
      expect(g.relatedTools.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedTools.length).toBeLessThanOrEqual(4);
      for (const t of g.relatedTools) expect(TOOL_SLUGS.has(t), t).toBe(true);
      expect(g.relatedGuides.length).toBeGreaterThanOrEqual(2);
      expect(g.relatedGuides.length).toBeLessThanOrEqual(3);
    });

    it("uses only root-relative internal links that point at known pages", () => {
      const slugs = new Set(GUIDES_B.map((x) => x.slug));
      for (const m of g.body.matchAll(/\]\(([^)]+)\)/g)) {
        const href = m[1];
        expect(href.startsWith("/"), `${g.slug}: ${href}`).toBe(true);
        if (href.startsWith("/guides/")) expect(slugs.has(href.slice(8)), href).toBe(true);
        else if (href !== "/commands" && href !== "/maps") expect(TOOL_SLUGS.has(href.slice(1)), href).toBe(true);
      }
    });
  });
});
