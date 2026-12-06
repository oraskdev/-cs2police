import { describe, expect, it } from "vitest";
import { ERRORS, ERROR_CATEGORIES, SRC } from "@/tools/gameplay/errors.data";
import { entryText, normalize, scoreEntry, searchErrors, tokens } from "@/tools/gameplay/errors.logic";

describe("error dataset", () => {
  it("has at least 40 complete, unique entries", () => {
    expect(ERRORS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(ERRORS.map((e) => e.id)).size).toBe(ERRORS.length);
    expect(new Set(ERRORS.map((e) => e.message)).size).toBe(ERRORS.length);
    const cats = new Set<string>(ERROR_CATEGORIES.map((c) => c.id));
    for (const e of ERRORS) {
      expect(cats.has(e.category), e.id).toBe(true);
      expect(e.key.length, e.id).toBeGreaterThan(3);
      expect(e.meaning.length, e.id).toBeGreaterThan(30);
      expect(e.causes.length, e.id).toBeGreaterThan(0);
      expect(e.fixes.length, e.id).toBeGreaterThan(0);
      if (e.official) expect(e.official.url, e.id).toMatch(/^https:\/\/(help\.steampowered\.com|www\.counter-strike\.net)\//);
    }
    for (const c of ERROR_CATEGORIES) expect(ERRORS.some((e) => e.category === c.id), c.id).toBe(true);
  });
  it("never suggests unsafe steps", () => {
    const all = ERRORS.flatMap((e) => e.fixes).join("\n").toLowerCase();
    for (const banned of ["regedit", "registry", "disable your antivirus", "disable antivirus", "turn off your antivirus", "disable windows defender", "disable vac", "bcdedit", "-insecure to", "run as administrator permanently"]) {
      expect(all.includes(banned), banned).toBe(false);
    }
    expect(Object.values(SRC).every((s) => s.url.startsWith("https://"))).toBe(true);
  });
});

describe("search", () => {
  it("finds an exact pasted message first", () => {
    expect(searchErrors("VAC was unable to verify your game session.")[0].id).toBe("vac-unable-verify");
    expect(searchErrors("Failed to reach any official servers")[0].id).toBe("failed-reach-official");
    expect(searchErrors("your client is out of date")[0].id).toBe("client-out-of-date");
  });
  it("finds entries from loose keywords", () => {
    expect(searchErrors("vac verify").map((e) => e.id).slice(0, 2)).toContain("vac-unable-verify");
    expect(searchErrors("cooldown")[0].id).toBe("cooldown");
    expect(searchErrors("max ping")[0].id).toBe("no-acceptable-ping");
    expect(searchErrors("afk kicked")[0].id).toBe("kicked-idle");
    expect(searchErrors("shader")[0].id).toBe("shader-compile");
    expect(searchErrors("replay expired").map((e) => e.id)).toContain("match-expired");
  });
  it("filters by category and returns everything for an empty query", () => {
    expect(searchErrors("")).toHaveLength(ERRORS.length);
    expect(searchErrors("   ", "demo").every((e) => e.category === "demo")).toBe(true);
    expect(searchErrors("vac", "demo")).toEqual([]);
  });
  it("returns nothing for unrelated text", () => {
    expect(searchErrors("banana pancakes recipe")).toEqual([]);
    expect(scoreEntry(ERRORS[0], "")).toBe(0);
  });
  it("normalises and tokenises", () => {
    expect(normalize("  VAC—was UNABLE!  ")).toBe("vac was unable");
    expect(tokens("the VAC error on my CS2")).toEqual(["vac"]);
  });
  it("renders a copyable text block", () => {
    const t = entryText(ERRORS.find((e) => e.id === "vac-unable-verify")!);
    expect(t).toContain("What to try, in order:");
    expect(t).toContain("1. Close Counter-Strike 2 completely");
    expect(t).toContain("Official reference: Verify Integrity of Game Files");
  });
});
