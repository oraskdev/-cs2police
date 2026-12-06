import { describe, expect, it } from "vitest";
import { COMMANDS, normalizeQuery, scoreCommand, searchCommands, toSearchItem, type CommandSearchItem } from "@/content/commands";
import { buildView, countLabel, groupByCategory } from "@/tools/data/commandSearch.logic";

const ITEMS = COMMANDS.map(toSearchItem);
const names = (list: CommandSearchItem[]) => list.map((c) => c.name);

describe("normalizeQuery", () => {
  it("lowercases and treats separators as spaces", () => {
    expect(normalizeQuery("  CL_Crosshair-Gap ")).toBe("cl crosshair gap");
    expect(normalizeQuery("+jump")).toBe("jump");
    expect(normalizeQuery("   ")).toBe("");
  });
});

describe("searchCommands", () => {
  it("returns everything, in original order, for an empty query", () => {
    expect(names(searchCommands(ITEMS, ""))).toEqual(names(ITEMS));
    expect(names(searchCommands(ITEMS, "   "))).toEqual(names(ITEMS));
  });

  it("does not mutate its input", () => {
    const before = names(ITEMS);
    searchCommands(ITEMS, "radar");
    expect(names(ITEMS)).toEqual(before);
  });

  it("ranks an exact name first", () => {
    expect(searchCommands(ITEMS, "fps_max")[0].name).toBe("fps_max");
    expect(searchCommands(ITEMS, "sensitivity")[0].name).toBe("sensitivity");
    expect(searchCommands(ITEMS, "bind")[0].name).toBe("bind");
  });

  it("is case-insensitive", () => {
    expect(names(searchCommands(ITEMS, "NOCLIP"))).toEqual(names(searchCommands(ITEMS, "noclip")));
    expect(searchCommands(ITEMS, "NoClip")[0].name).toBe("noclip");
  });

  it("matches words regardless of underscores", () => {
    expect(searchCommands(ITEMS, "crosshair gap")[0].name).toBe("cl_crosshair_gap");
    expect(searchCommands(ITEMS, "cl crosshair gap")[0].name).toBe("cl_crosshair_gap");
  });

  it("finds hold actions with or without the plus sign", () => {
    expect(searchCommands(ITEMS, "+jump")[0].name).toBe("+jump");
    expect(searchCommands(ITEMS, "jump")[0].name).toBe("+jump");
  });

  it("searches summaries so commands can be found by purpose", () => {
    expect(names(searchCommands(ITEMS, "left hand"))).toContain("cl_prefer_lefthanded");
    expect(names(searchCommands(ITEMS, "radar zoom"))).toContain("cl_radar_scale");
    expect(names(searchCommands(ITEMS, "netgraph"))).toContain("cl_hud_telemetry_serverrecvmargin_graph_show");
  });

  it("ranks name matches above summary-only matches", () => {
    const res = names(searchCommands(ITEMS, "radar"));
    const firstSummaryOnly = res.findIndex((n) => !n.includes("radar"));
    const lastNameMatch = res.reduce((last, n, i) => (n.includes("radar") ? i : last), -1);
    expect(lastNameMatch).toBeGreaterThanOrEqual(0);
    if (firstSummaryOnly !== -1) expect(firstSummaryOnly).toBeGreaterThan(lastNameMatch);
  });

  it("requires every word to match", () => {
    expect(searchCommands(ITEMS, "crosshair zzzzqq")).toEqual([]);
    expect(searchCommands(ITEMS, "qwertyuiopasdf")).toEqual([]);
  });

  it("filters by category", () => {
    const cross = searchCommands(ITEMS, "", "crosshair");
    expect(cross.length).toBeGreaterThan(0);
    expect(cross.every((c) => c.category === "crosshair")).toBe(true);
    expect(searchCommands(ITEMS, "noclip", "crosshair")).toEqual([]);
    expect(searchCommands(ITEMS, "noclip", "practice")[0].name).toBe("noclip");
    expect(searchCommands(ITEMS, "", "all").length).toBe(ITEMS.length);
  });

  it("finds every command by its own exact name as the top result", () => {
    for (const c of ITEMS) expect(searchCommands(ITEMS, c.name)[0].name, c.name).toBe(c.name);
  });

  it("is deterministic", () => {
    expect(names(searchCommands(ITEMS, "mp"))).toEqual(names(searchCommands(ITEMS, "mp")));
  });
});

describe("scoreCommand", () => {
  const item: CommandSearchItem = { name: "cl_radar_scale", slug: "cl-radar-scale", category: "hud-radar", type: "cvar", summary: "cl_radar_scale sets how zoomed in the radar map is.", requiresCheats: false };

  it("scores exact > prefix > contains > summary > none", () => {
    const exact = scoreCommand(item, "cl_radar_scale");
    const prefix = scoreCommand(item, "cl_radar");
    const contains = scoreCommand(item, "radar");
    const summary = scoreCommand(item, "zoomed");
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(contains);
    expect(contains).toBeGreaterThan(summary);
    expect(summary).toBeGreaterThan(0);
    expect(scoreCommand(item, "viewmodel")).toBe(0);
  });

  it("treats an empty query as a match", () => {
    expect(scoreCommand(item, "")).toBeGreaterThan(0);
  });
});

describe("search view helpers", () => {
  const cats = [
    { id: "crosshair" as const, label: "Crosshair" },
    { id: "practice" as const, label: "Practice" },
    { id: "audio" as const, label: "Audio" },
  ];

  it("groups by category in the given order and drops empty groups", () => {
    const subset = ITEMS.filter((c) => c.category === "practice" || c.category === "crosshair");
    const groups = groupByCategory(subset, cats);
    expect(groups.map((g) => g.category.id)).toEqual(["crosshair", "practice"]);
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(subset.length);
  });

  it("only groups while the query is empty", () => {
    expect(buildView(ITEMS, cats, "", "all", true).groups).not.toBeNull();
    expect(buildView(ITEMS, cats, "radar", "all", true).groups).toBeNull();
    expect(buildView(ITEMS, cats, "", "all", false).groups).toBeNull();
    expect(buildView(ITEMS, cats, "radar", "all", true).results.length).toBeGreaterThan(0);
  });

  it("labels counts", () => {
    expect(countLabel(150, 150)).toBe("150 commands");
    expect(countLabel(3, 150)).toBe("3 of 150 commands");
    expect(countLabel(1, 1)).toBe("1 command");
    expect(countLabel(0, 150)).toBe("0 of 150 commands");
  });
});
