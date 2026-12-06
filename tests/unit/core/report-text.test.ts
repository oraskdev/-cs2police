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

import { chatBindCommand, chatLine, chatSayCommand } from "@/tools/steam/reportText";

describe("in-game chat line", () => {
  it("names the reason and the site, never a player, and fits the chat limit", () => {
    for (const r of ["aim_hacking", "wall_hacking", "other_hacking", "griefing", "abusive_comms", "unknown"]) {
      const l = chatLine(r);
      expect(l).toContain("CS2Police.com");
      expect(l.length).toBeLessThanOrEqual(127);
      expect(l).toMatch(/^[\x20-\x7E]+$/);
      expect(l).not.toMatch(/["';]|7656119/);
    }
    expect(chatLine("aim_hacking")).toContain("for aim hacking");
    expect(chatLine("unknown")).toBe("Reported a player with CS2Police.com - Play fair. Fight cheaters.");
  });
  it("builds a say command and a one-key bind", () => {
    expect(chatSayCommand("griefing")).toBe(`say "${chatLine("griefing")}"`);
    expect(chatBindCommand("griefing", "F9")).toBe(`bind "F9" "say ${chatLine("griefing")}"`);
  });
});

import { reportHandoffFragment, steamReportUrl } from "@/tools/steam/reportText";

describe("extension hand-off link", () => {
  it("round-trips the reason and text, including non-ASCII names, in a URL-safe fragment", () => {
    const text = "Player: Имя ★ 阿乐 (SteamID64 76561198000100001)";
    const frag = reportHandoffFragment("wall_hacking", text);
    expect(frag).toMatch(/^cs2p=[A-Za-z0-9_-]+$/);
    expect(JSON.parse(Buffer.from(frag.slice(5), "base64url").toString("utf8"))).toEqual({ r: "wall_hacking", t: text });
    expect(steamReportUrl("76561198000100001", "wall_hacking", text)).toBe(`https://steamcommunity.com/profiles/76561198000100001#${frag}`);
  });
});
