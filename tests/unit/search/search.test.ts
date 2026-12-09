import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analyticsQuery, damerauLevenshtein, groupHits, normalize, searchDocs, tokenScore } from "@/lib/search/fuzzy";
import { buildSearchIndex, keywordString, registerSearchSource, SEARCH_SOURCES } from "@/lib/search/sources";
import type { SearchIndex } from "@/lib/search/types";
import { db } from "@/lib/db";

let index: SearchIndex;
beforeAll(async () => { index = await buildSearchIndex(); });
afterAll(async () => { await db.$disconnect(); });

const top = (q: string, n = 3) => searchDocs(index.docs, q).slice(0, n).map((h) => h.doc.id);

describe("damerauLevenshtein", () => {
  it("counts insertions, deletions, substitutions and adjacent transpositions as 1", () => {
    expect(damerauLevenshtein("crosshair", "crosshair")).toBe(0);
    expect(damerauLevenshtein("crosshar", "crosshair")).toBe(1);
    expect(damerauLevenshtein("crosshiar", "crosshair")).toBe(1);
    expect(damerauLevenshtein("chekc", "check")).toBe(1);
    expect(damerauLevenshtein("sensitivty", "sensitivity")).toBe(1);
    expect(damerauLevenshtein("abc", "xyz", 1)).toBe(2);
  });
  it("gives up early beyond the limit", () => {
    expect(damerauLevenshtein("a", "abcdef", 2)).toBe(3);
  });
});

describe("tokenScore", () => {
  it("ranks exact > prefix > substring > typo, and never fuzzes short tokens", () => {
    const exact = tokenScore("edpi", ["edpi"]);
    const prefix = tokenScore("cross", ["crosshair"]);
    const sub = tokenScore("hair", ["crosshair"]);
    const typo = tokenScore("crosshiar", ["crosshair"]);
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(sub);
    expect(sub).toBeGreaterThan(0);
    expect(typo).toBeGreaterThan(0);
    expect(tokenScore("vax", ["vac"])).toBe(0);
  });
});

describe("universal search scorer", () => {
  it("finds tools despite typos", () => {
    expect(top("crosshar")).toContain("tool:cs2-crosshair-generator");
    expect(top("crosshiar generator")[0]).toBe("tool:cs2-crosshair-generator");
    expect(top("vac ban chekc")[0]).toBe("tool:vac-ban-checker");
    expect(top("edpi")[0]).toBe("tool:edpi-calculator");
    expect(top("edpi calculater")[0]).toBe("tool:edpi-calculator");
    expect(top("sensitivty converter")[0]).toBe("tool:cs2-sensitivity-converter");
  });
  it("finds maps, callouts and console commands", () => {
    expect(top("mirage")).toContain("map:mirage");
    const gap = index.docs.find((d) => d.title === "cl_crosshair_gap")!;
    expect(top("cl_crosshair_gap")[0]).toBe(gap.id);
    expect(top("crosshair gap", 5)).toContain(gap.id);
    expect(searchDocs(index.docs, "jungle").some((h) => h.doc.id.startsWith("callout:mirage:"))).toBe(true);
  });
  it("returns nothing for gibberish and for empty queries", () => {
    expect(searchDocs(index.docs, "qzxwvk")).toEqual([]);
    expect(searchDocs(index.docs, "   ")).toEqual([]);
  });
  it("is case and punctuation insensitive", () => {
    expect(top("EDPI")).toEqual(top("edpi"));
    expect(normalize("Cl_Crosshair-Gap!")).toBe("cl crosshair gap");
  });
  it("groups hits by type, capped per group, in best-hit order", () => {
    const labels = Object.fromEntries(index.groups.map((g) => [g.type, g.label]));
    const groups = groupHits(searchDocs(index.docs, "crosshair"), labels, 3);
    expect(groups.length).toBeGreaterThan(1);
    for (const g of groups) expect(g.hits.length).toBeLessThanOrEqual(3);
    expect(groups[0].hits[0].score).toBeGreaterThanOrEqual(groups[1].hits[0].score);
    expect(groups.find((g) => g.type === "command")?.label).toBe("Console commands");
  });
  it("normalises analytics queries: lowercase, collapsed, at most 60 chars", () => {
    expect(analyticsQuery("  VAC   Ban ")).toBe("vac ban");
    expect(analyticsQuery("x".repeat(100))).toHaveLength(60);
  });
});

describe("search index", () => {
  it("has unique ids, site-relative URLs and short descriptions", () => {
    const ids = index.docs.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of index.docs) {
      expect(d.url.startsWith("/")).toBe(true);
      expect(d.url.startsWith("//")).toBe(false);
      expect(d.id.startsWith(`${d.type}:`)).toBe(true);
      expect((d.desc ?? "").length).toBeLessThanOrEqual(100);
    }
  });
  it("covers every section and never lists unavailable tools", () => {
    const types = new Set(index.docs.map((d) => d.type));
    for (const t of ["tool", "page", "map", "callout", "guide", "command"]) expect(types.has(t)).toBe(true);
    expect(ids(index).has("tool:report-cs2-player")).toBe(false);
    expect([...ids(index)].some((id) => id === "tool:faceit-stats")).toBe(false);
  });
  it("only suggests docs that exist", () => {
    expect(index.suggested.length).toBeGreaterThan(3);
    for (const s of index.suggested) expect(ids(index).has(s)).toBe(true);
  });
  it("stays small enough to ship to the browser", () => {
    expect(JSON.stringify(index).length).toBeLessThan(200_000);
  });
  it("de-duplicates ids across sources and survives a failing source", async () => {
    const idx = await buildSearchIndex([
      { type: "x", label: "X", load: () => [{ id: "x:1", type: "x", title: "One", url: "/one" }, { id: "x:1", type: "x", title: "Dup", url: "/dup" }] },
      { type: "y", label: "Y", load: () => { throw new Error("down"); } },
    ]);
    expect(idx.docs.map((d) => d.title)).toEqual(["One"]);
  });
  it("accepts registered sources", async () => {
    const before = SEARCH_SOURCES.length;
    registerSearchSource({ type: "test-src", label: "Test", load: () => [{ id: "test-src:a", type: "test-src", title: "Synthetic entry", url: "/x" }] });
    registerSearchSource({ type: "test-src", label: "Test", load: () => [] });
    expect(SEARCH_SOURCES.length).toBe(before + 1);
    SEARCH_SOURCES.splice(SEARCH_SOURCES.findIndex((s) => s.type === "test-src"), 1);
  });
  it("keywordString drops title words and duplicates", () => {
    expect(keywordString("eDPI Calculator", ["edpi calc", "Mouse DPI", "dpi"])).toBe("calc mouse dpi");
  });
});

function ids(i: SearchIndex) { return new Set(i.docs.map((d) => d.id)); }
