import { describe, expect, it } from "vitest";
import { allFormats, isSteamId64, parseSteamInput, toSteamId2, toSteamId3 } from "@/lib/steam/ids";

const ID = "76561197960287930"; // synthetic well-known test account id

describe("steam id parsing", () => {
  it("accepts SteamID64", () => expect(parseSteamInput(ID)).toEqual({ kind: "steamid64", steamId64: ID }));
  it("converts SteamID2 and SteamID3 both ways", () => {
    expect(toSteamId2(ID)).toBe("STEAM_1:0:11101");
    expect(toSteamId3(ID)).toBe("[U:1:22202]");
    expect(parseSteamInput("STEAM_1:0:11101")).toEqual({ kind: "steamid64", steamId64: ID });
    expect(parseSteamInput("STEAM_0:0:11101")).toEqual({ kind: "steamid64", steamId64: ID });
    expect(parseSteamInput("[U:1:22202]")).toEqual({ kind: "steamid64", steamId64: ID });
    expect(parseSteamInput("U:1:22202")).toEqual({ kind: "steamid64", steamId64: ID });
  });
  it("parses profile URLs", () => {
    for (const u of [`https://steamcommunity.com/profiles/${ID}`, `steamcommunity.com/profiles/${ID}/`, `http://steamcommunity.com/profiles/${ID}?l=en`])
      expect(parseSteamInput(u)).toEqual({ kind: "steamid64", steamId64: ID });
  });
  it("parses vanity URLs and bare vanity only when allowed", () => {
    expect(parseSteamInput("https://steamcommunity.com/id/some_name/")).toEqual({ kind: "vanity", vanity: "some_name" });
    expect(parseSteamInput("some_name").kind).toBe("invalid");
    expect(parseSteamInput("some_name", { allowBareVanity: true })).toEqual({ kind: "vanity", vanity: "some_name" });
  });
  it("rejects hostile and malformed input", () => {
    for (const bad of ["", "   ", "12345678901234567", "https://evil.example/profiles/" + ID, "https://steamcommunity.com.evil.example/id/x", "javascript:alert(1)", "<script>", "STEAM_1:2:5", "[U:1:0]", "a".repeat(300), "https://steamcommunity.com/id/../../admin"])
      expect(parseSteamInput(bad).kind, bad).toBe("invalid");
  });
  it("validates the individual-account range", () => {
    expect(isSteamId64(ID)).toBe(true);
    expect(isSteamId64("76561197960265728")).toBe(false); // account id 0
    expect(isSteamId64("103582791429521408")).toBe(false); // a group id
  });
  it("lists all formats consistently", () => {
    const f = allFormats(ID);
    expect(JSON.stringify(f)).toContain(ID);
    expect(JSON.stringify(f)).toContain("22202");
  });
});
