import { describe, expect, it } from "vitest";
import { mapPlayer, mapStats, faceitEnabled, enabledModuleTools, faceitLookup } from "@/lib/faceit";
import { ALL_TOOLS, LIVE_TOOLS, MODULE_TOOLS, UNAVAILABLE_TOOLS } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";

describe("FACEIT optional module", () => {
  it("declares its tools outside the live and unavailable lists", () => {
    expect(MODULE_TOOLS.map((t) => t.slug).sort()).toEqual(["faceit-profile-finder", "faceit-stats"]);
    for (const t of MODULE_TOOLS) {
      expect(LIVE_TOOLS).not.toContain(t);
      expect(UNAVAILABLE_TOOLS).not.toContain(t);
      expect(TOOL_COMPONENTS[t.slug]).toBeTruthy();
      expect(t.title.length).toBeLessThanOrEqual(60);
      expect(t.description.length).toBeLessThanOrEqual(160);
    }
    // No live tool links to a module tool, so nothing points at a 404 while the module is off.
    for (const t of LIVE_TOOLS) for (const r of t.related) expect(MODULE_TOOLS.some((m) => m.slug === r)).toBe(false);
    expect(ALL_TOOLS.length).toBe(LIVE_TOOLS.length + UNAVAILABLE_TOOLS.length + MODULE_TOOLS.length);
  });

  it("is off without a key: no tools exposed and no outbound lookup", async () => {
    expect(await faceitEnabled()).toBe(false);
    expect(await enabledModuleTools()).toEqual([]);
    expect(await faceitLookup("76561197960287930", true)).toEqual({ ok: false, status: 404, error: "Not found" });
  });

  it("maps a player defensively and never invents values", () => {
    const p = mapPlayer({ player_id: "abc-123", nickname: "some one", country: "de", avatar: "https://evil.example/x.png", verified: true, games: { cs2: { skill_level: 7, faceit_elo: "1420", region: "EU" }, csgo: { skill_level: 10 } } });
    expect(p).toEqual({ playerId: "abc-123", nickname: "some one", country: "DE", avatar: null, profileUrl: "https://www.faceit.com/en/players/some%20one", verified: true, cs2: { skillLevel: 7, elo: 1420, region: "EU" } });
    expect(mapPlayer({ player_id: "x", nickname: "n" })?.cs2).toBeNull();
    expect(mapPlayer({ player_id: "x", nickname: "n", games: { cs2: {} } })?.cs2).toEqual({ skillLevel: null, elo: null, region: null });
    expect(mapPlayer({ nickname: "n" })).toBeNull();
    expect(mapPlayer({})).toBeNull();
  });

  it("shows only lifetime fields FACEIT returned", () => {
    expect(mapStats({ lifetime: { Matches: "312", "Win Rate %": "54", "Average K/D Ratio": "1.12", Secret: "x", "Recent Results": ["1", "0"] } })).toEqual([
      { label: "Matches", value: "312" }, { label: "Win Rate %", value: "54" }, { label: "Average K/D Ratio", value: "1.12" },
    ]);
    expect(mapStats({ lifetime: {} })).toBeNull();
    expect(mapStats({})).toBeNull();
  });
});
