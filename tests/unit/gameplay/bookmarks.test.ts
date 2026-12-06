import { describe, expect, it } from "vitest";
import { DEMO_COMMANDS_REF, exportText, formatTime, gotoCommand, makeBookmark, parseImport, parseTickOrTime, parseTime, secondsToTick, serialize, sortBookmarks, tickToSeconds, clampTickRate, type BookmarkFile } from "@/tools/gameplay/bookmarks.logic";

describe("tick and time conversion", () => {
  it("converts at 64 tick", () => {
    expect(tickToSeconds(12800, 64)).toBe(200);
    expect(secondsToTick(200, 64)).toBe(12800);
    expect(secondsToTick(90.5, 64)).toBe(5792);
    expect(tickToSeconds(6400, 128)).toBe(50);
  });
  it("guards the tick rate", () => {
    expect(clampTickRate(0)).toBe(1);
    expect(clampTickRate(NaN)).toBe(64);
    expect(clampTickRate(63.6)).toBe(64);
  });
  it("formats and parses clock times", () => {
    expect(formatTime(200)).toBe("3:20");
    expect(formatTime(5)).toBe("0:05");
    expect(formatTime(3725.9)).toBe("1:02:05");
    expect(parseTime("3:20")).toBe(200);
    expect(parseTime("1:02:05")).toBe(3725);
    expect(parseTime("0:07.5")).toBe(7.5);
    expect(parseTime("3:75")).toBeNull();
    expect(parseTime("abc")).toBeNull();
  });
  it("accepts a tick or a time", () => {
    expect(parseTickOrTime("12800", 64)).toEqual({ ok: true, tick: 12800, from: "tick" });
    expect(parseTickOrTime(" 3:20 ", 64)).toEqual({ ok: true, tick: 12800, from: "time" });
    expect(parseTickOrTime("", 64).ok).toBe(false);
    expect(parseTickOrTime("-5", 64).ok).toBe(false);
    expect(parseTickOrTime("12.5", 64).ok).toBe(false);
  });
  it("builds the goto command", () => {
    expect(gotoCommand(12800)).toBe("demo_gototick 12800");
    expect(gotoCommand(-4.2)).toBe("demo_gototick 0");
    expect(DEMO_COMMANDS_REF.map((c) => c.command.split(" ")[0])).toEqual(["playdemo", "demoui", "demo_gototick", "demo_pause", "demo_resume", "demo_togglepause", "demo_timescale", "demo_info"]);
  });
});

describe("bookmark list", () => {
  const file: BookmarkFile = {
    version: 1, demoName: "match730_003.dem", tickRate: 64,
    bookmarks: [
      makeBookmark({ round: 14, tick: 96000, player: "  PlayerTwo ", note: "Pre-fire through smoke", category: "report" }, "b"),
      makeBookmark({ round: 3, tick: 12800, player: "", note: "My bad peek\u0007 mid", category: "review" }, "a"),
      makeBookmark({ round: 250, tick: 50000.9, player: "x".repeat(100), note: "", category: "clip" }, "c"),
    ],
  };
  it("normalises entries", () => {
    expect(file.bookmarks[0].player).toBe("PlayerTwo");
    expect(file.bookmarks[1].note).toBe("My bad peek mid");
    expect(file.bookmarks[2]).toMatchObject({ round: null, tick: 50000 });
    expect(file.bookmarks[2].player).toHaveLength(64);
  });
  it("sorts by tick", () => {
    expect(sortBookmarks(file.bookmarks).map((b) => b.id)).toEqual(["a", "c", "b"]);
  });
  it("exports a plain-text timeline", () => {
    const t = exportText(file);
    expect(t).toContain("Demo: match730_003.dem");
    expect(t).toContain("- Round 3 | tick 12800 | 3:20 into the demo | [Review]");
    expect(t).toContain("- Round 14 | tick 96000 | 25:00 into the demo | [Report evidence] | player: PlayerTwo");
    expect(t).toContain("  demo_gototick 96000");
    expect(t.indexOf("tick 12800")).toBeLessThan(t.indexOf("tick 96000"));
  });
  it("round-trips through JSON", () => {
    const r = parseImport(serialize(file));
    if (!r.ok) throw new Error(r.error);
    expect(r.skipped).toBe(0);
    expect(r.file.demoName).toBe("match730_003.dem");
    expect(r.file.bookmarks.map((b) => b.tick)).toEqual([12800, 50000, 96000]);
  });
  it("rejects bad files and skips bad rows", () => {
    expect(parseImport("{nope").ok).toBe(false);
    expect(parseImport("[]").ok).toBe(false);
    expect(parseImport('{"bookmarks":5}').ok).toBe(false);
    const r = parseImport(JSON.stringify({ demoName: 7, tickRate: "fast", bookmarks: [{ tick: 10, category: "clip", id: "z" }, { tick: 20, category: "clip", id: "z" }, { tick: -1, category: "clip" }, { tick: 5, category: "accuse" }, null, { tick: "9", category: "clip" }] }));
    if (!r.ok) throw new Error(r.error);
    expect(r.file.demoName).toBe("");
    expect(r.file.tickRate).toBe(64);
    expect(r.file.bookmarks.map((b) => b.id)).toEqual(["z", "zx"]);
    expect(r.skipped).toBe(4);
  });
});
