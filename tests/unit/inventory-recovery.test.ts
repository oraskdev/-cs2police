import { describe, expect, it } from "vitest";
import { inventoryAccount, inventoryCopy } from "@/tools/inventory/input";
import { parseSteamInput } from "@/lib/steam/ids";
import { COMMUNITY_FULL } from "../fixtures/inventory";

describe("Inventory lookup recovery", () => {
  const id = "76561198045277210";
  it("accepts real profile inventory links, including CS2 fragments and language settings", () => {
    for (const url of [
      id,
      "https://steamcommunity.com/profiles/" + id + "/inventory/#730_2_123",
      "steamcommunity.com/inventory/" + id + "/730/2?l=english&count=2000",
    ]) {
      expect(inventoryAccount(url)).toBe(
        id === url || url.includes("/inventory/" + id)
          ? id
          : "https://steamcommunity.com/profiles/" + id,
      );
      expect(parseSteamInput(inventoryAccount(url))).toEqual({
        kind: "steamid64",
        steamId64: id,
      });
    }
    expect(
      parseSteamInput(
        inventoryAccount(
          "steamcommunity.com/id/example/inventory/?l=german#730",
        ),
      ),
    ).toEqual({ kind: "vanity", vanity: "example" });
    for (const url of [
      "https://example.com/id/person/inventory",
      "https://steamcommunity.com/inventory/" + id + "/440/2",
      "https://steamcommunity.com/id/name/tradeoffer",
    ]) {
      expect(parseSteamInput(inventoryAccount(url)).kind).toBe("invalid");
    }
  });
  it("accepts full page copies and helper exports but filters accidental clipboard contents", () => {
    const raw = JSON.stringify(COMMUNITY_FULL);
    expect(inventoryCopy("Pretty-print\n" + raw)).toBe(raw);
    expect(inventoryCopy("[" + raw + "]")).toBe("[" + raw + "]");
    for (const bad of [
      "text",
      "{}",
      '{"assets":[],"descriptions":[]}',
      raw.slice(2),
      JSON.stringify({
        ...COMMUNITY_FULL,
        assets: [{ classid: 9, appid: 440 }],
      }),
    ])
      expect(inventoryCopy(bad)).toBeNull();
  });
});
