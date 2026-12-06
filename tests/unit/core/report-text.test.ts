import { describe, expect, it } from "vitest";
import { buildReportText, steamAppUrl, steamProfileUrl } from "@/tools/steam/reportText";

describe("report text", () => {
  it("builds a factual report with only what the user supplied", () => {
    expect(buildReportText({ steamId: "76561197960287930", name: "Some Player", reason: "wall_hacking" })).toBe(
      "Counter-Strike 2 report: suspected wall hacking.\nPlayer: Some Player (SteamID64 76561197960287930)");
    expect(buildReportText({ steamId: "76561197960287930", name: null, reason: "aim_hacking", matchContext: " Premier, Mirage ", evidence: "Round 9, tick 41200\u0007" })).toBe(
      "Counter-Strike 2 report: suspected aim hacking.\nPlayer: (SteamID64 76561197960287930)\nMatch: Premier, Mirage\nWhat I saw: Round 9, tick 41200");
  });
  it("never states guilt or promises an outcome", () => {
    const t = buildReportText({ steamId: "76561197960287930", name: "x", reason: "other_hacking", evidence: "y" });
    expect(t).toMatch(/suspected/);
    expect(t).not.toMatch(/is a cheater|confirmed|will be banned/i);
  });
  it("limits length and links only to Steam", () => {
    expect(buildReportText({ steamId: "76561197960287930", reason: "griefing", evidence: "a".repeat(5000) }).length).toBeLessThan(1700);
    expect(steamProfileUrl("76561197960287930")).toBe("https://steamcommunity.com/profiles/76561197960287930");
    expect(steamAppUrl("76561197960287930")).toBe("steam://openurl/https://steamcommunity.com/profiles/76561197960287930");
  });
});
