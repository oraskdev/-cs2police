import { describe, expect, it } from "vitest";
import { LINEUPS } from "@/content/lineups";
import { PAGE_LINEUPS, LINEUP_PAGE_MAPS, getPageLineup, isPageEligible, lineupPath, lineupSeo, lineupSlug, setposCommand, substantiveNote } from "@/content/lineups/pages";
import { WEAPONS } from "@/content/weapons";
import { MAPS } from "@/content/maps";
import { GUIDES } from "@/content/guides";
import { sitemapUrls } from "@/lib/sitemap";
import { GOOGLE_SECTIONS } from "@/lib/google-focus";
import { LIVE_TOOLS } from "@/tools/registry";
import { freeToolDescription, freeToolTitle, MAX_BASE_TITLE, MAX_DESCRIPTION } from "@/tools/free-seo";

const SUFFIX = " | CS2Police".length;

describe("lineup pages are generated only for complete entries", () => {
  it("publishes a strict subset of the dataset", () => {
    expect(PAGE_LINEUPS.length).toBeGreaterThan(200);
    expect(PAGE_LINEUPS.length).toBeLessThan(LINEUPS.length);
    expect(LINEUPS.filter(isPageEligible).length).toBe(PAGE_LINEUPS.length);
  });

  it("requires full geometry and a real author instruction", () => {
    for (const l of PAGE_LINEUPS) {
      expect(l.stand.length).toBe(3);
      expect(l.aim.length).toBe(2);
      expect(l.land.length).toBe(3);
      expect(substantiveNote(l).length).toBeGreaterThanOrEqual(8);
    }
    const base = PAGE_LINEUPS[0];
    expect(isPageEligible({ ...base, standNote: "jump throw", aimNote: "" })).toBe(false);
    expect(isPageEligible({ ...base, land: [1, 2] as unknown as typeof base.land })).toBe(false);
  });

  it("has unique paths, titles and descriptions within crawl limits", () => {
    const seo = PAGE_LINEUPS.map(lineupSeo);
    for (const key of ["path", "title", "description"] as const) expect(new Set(seo.map((s) => s[key])).size).toBe(PAGE_LINEUPS.length);
    for (const s of seo) {
      expect(s.title.length + SUFFIX, s.path).toBeLessThanOrEqual(70);
      expect(s.description.length, s.path).toBeGreaterThanOrEqual(70);
      expect(s.description.length, s.path).toBeLessThanOrEqual(170);
    }
  });

  it("resolves every page path back to its lineup and builds a practice command", () => {
    for (const l of PAGE_LINEUPS) {
      expect(lineupPath(l)).toBe(`/lineups/${l.map}/${lineupSlug(l)}`);
      expect(getPageLineup(l.map, lineupSlug(l))).toBe(l);
      expect(setposCommand(l)).toMatch(/^setpos -?[\d.]+ -?[\d.]+ -?[\d.]+; setang -?[\d.]+ -?[\d.]+ 0$/);
    }
    expect(getPageLineup("mirage", "not-a-lineup-00000000")).toBeUndefined();
  });
});

describe("sitemaps", () => {
  const paths = async (name: Parameters<typeof sitemapUrls>[0]) => (await sitemapUrls(name)).map((u) => new URL(u.loc).pathname);

  it("lists the weapon index and one page per weapon", async () => {
    const p = await paths("weapons");
    expect(p.length).toBe(WEAPONS.length + 1);
    expect(p).toContain("/weapons");
    expect(p).toContain("/weapons/ak-47");
  });

  it("lists the lineup hub and map hubs, and lineup details only while Google is offered them", async () => {
    const p = await paths("lineups");
    expect(p.length).toBe(1 + LINEUP_PAGE_MAPS.length + (GOOGLE_SECTIONS.lineupDetails ? PAGE_LINEUPS.length : 0));
    expect(new Set(p).size).toBe(p.length);
    for (const l of LINEUPS.filter((x) => !isPageEligible(x))) expect(p).not.toContain(lineupPath(l));
  });

  it("lists each map page and its training page", async () => {
    const p = await paths("maps");
    expect(p.length).toBe(MAPS.length * 2);
    for (const m of MAPS) expect(p).toContain(`/maps/${m.slug}/training`);
  });

  it("lists every guide once", async () => {
    const p = await paths("guides");
    expect(p.length).toBe(GUIDES.length);
    expect(new Set(p).size).toBe(p.length);
  });
});

describe("free tool titles and descriptions stay within crawl limits", () => {
  it.each(LIVE_TOOLS.map((t) => [t.slug, t] as const))("%s", (_slug, t) => {
    const title = freeToolTitle(t), desc = freeToolDescription(t);
    expect(title.length).toBeLessThanOrEqual(MAX_BASE_TITLE);
    expect(title.length + SUFFIX).toBeLessThanOrEqual(70);
    expect(desc.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
    expect(desc.length).toBeGreaterThanOrEqual(70);
  });

  it("keeps the free wording on most live tools", () => {
    const free = LIVE_TOOLS.filter((t) => /\bfree\b/i.test(freeToolTitle(t)));
    expect(free.length / LIVE_TOOLS.length).toBeGreaterThan(0.75);
  });
});
