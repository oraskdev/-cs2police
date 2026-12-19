import { describe, expect, it } from "vitest";
import { CS2_RANKS, MAP_PAGES, hasMapPage, mapLabel, mapRankSpread, mapSlug, premierTier, rankFamily, rankName, recentForm, sortMapRanks } from "@/lib/steam/ranks";
import { MAPS } from "@/content/maps";
import { ALL_TOOLS } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";

describe("skill groups", () => {
  it("names the 18 groups and never invents one", () => {
    expect(CS2_RANKS).toHaveLength(18);
    expect(rankName(1)).toBe("Silver I");
    expect(rankName(18)).toBe("Global Elite");
    expect(rankName(0)).toBe("Rank 0");
    expect(rankName(19)).toBe("Rank 19");
    expect([1, 6, 7, 10, 11, 14, 15, 16, 17, 18, 0, 2.5].map(rankFamily)).toEqual(["silver", "silver", "nova", "nova", "guardian", "guardian", "eagle", "eagle", "supreme", "global", "unknown", "unknown"]);
  });
  it("labels maps and links only maps that have a guide page", () => {
    expect(mapLabel("de_mirage")).toBe("Mirage");
    expect(mapSlug("cs_office")).toBe("office");
    expect(hasMapPage("de_dust2")).toBe(true);
    expect(hasMapPage("de_basalt")).toBe(false);
    expect([...MAP_PAGES].sort()).toEqual(MAPS.map((m) => m.slug).sort());
  });
});

describe("Premier colour tiers", () => {
  it("changes colour every 5,000 points", () => {
    expect(premierTier(0)).toMatchObject({ name: "Grey", from: 0, to: 4999, toNext: 5000 });
    expect(premierTier(4999)).toMatchObject({ name: "Grey", toNext: 1 });
    expect(premierTier(5000)).toMatchObject({ name: "Light blue", from: 5000, to: 9999 });
    expect(premierTier(12345)).toMatchObject({ name: "Blue", toNext: 2655 });
    expect(premierTier(15000)!.name).toBe("Purple");
    expect(premierTier(20000)!.name).toBe("Pink");
    expect(premierTier(25000)!.name).toBe("Red");
    expect(premierTier(31000)).toMatchObject({ name: "Gold", to: null, toNext: null });
  });
  it("returns nothing for values that are not a rating", () => {
    expect(premierTier(-1)).toBeNull();
    expect(premierTier(Number.NaN)).toBeNull();
  });
});

describe("map rank spread", () => {
  const ranks = [{ map: "de_nuke", rank: 8 }, { map: "de_mirage", rank: 12 }, { map: "de_inferno", rank: 12 }, { map: "de_dust2", rank: 10 }];
  it("names every best and lowest map and the gap", () => {
    const s = mapRankSpread(ranks)!;
    expect(s.best.map((r) => r.map).sort()).toEqual(["de_inferno", "de_mirage"]);
    expect(s.worst).toEqual([{ map: "de_nuke", rank: 8 }]);
    expect(s.spread).toBe(4);
    expect(sortMapRanks(ranks).map((r) => r.map)).toEqual(["de_inferno", "de_mirage", "de_dust2", "de_nuke"]);
  });
  it("names no best or lowest map without a real difference", () => {
    expect(mapRankSpread([])).toBeNull();
    expect(mapRankSpread([{ map: "de_nuke", rank: 8 }])).toBeNull();
    expect(mapRankSpread([{ map: "de_nuke", rank: 8 }, { map: "de_mirage", rank: 8 }])).toBeNull();
    expect(mapRankSpread([{ map: "de_nuke", rank: 8 }, { map: "de_mirage", rank: 40 }])).toBeNull(); // out-of-range rank ignored
  });
});

describe("recent form", () => {
  it("counts results and keeps unknown results out of the percentage", () => {
    const f = recentForm([{ outcome: "win", map: "de_mirage" }, { outcome: "win", map: "de_mirage" }, { outcome: "loss", map: "de_nuke" }, { outcome: "tie", map: null }, { outcome: null, map: "de_nuke" }]);
    expect(f).toMatchObject({ win: 2, loss: 1, tie: 1, unknown: 1, decided: 4, winPct: 50 });
    expect(f.perMap[0]).toEqual({ map: "de_mirage", win: 2, loss: 0, tie: 0 });
    expect(recentForm([]).winPct).toBeNull();
  });
});

describe("rank tools are registered", () => {
  it("each has live metadata, a component and distinct copy", () => {
    const slugs = ["cs2-map-rank-checker", "cs2-premier-rating-checker", "cs2-wingman-rank-checker", "cs2-win-rate-checker", "cs2-aim-stats-checker", "cs2-player-rank-compare"];
    const tools = slugs.map((s) => ALL_TOOLS.find((t) => t.slug === s)!);
    for (const t of tools) {
      expect(t, "registered").toBeTruthy();
      expect(t.status).toBe("live");
      expect(TOOL_COMPONENTS[t.slug], t.slug).toBeTruthy();
      expect(t.dataDeps.join(" ")).toMatch(/Leetify/);
      expect(t.summary).toMatch(/Leetify/); // the data source and its limit are stated up front
    }
    expect(new Set(tools.map((t) => t.title)).size).toBe(slugs.length);
    expect(new Set(tools.map((t) => t.description)).size).toBe(slugs.length);
  });
});
