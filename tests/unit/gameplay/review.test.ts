import { describe, expect, it } from "vitest";
import { REVIEW_CATEGORIES, SUGGESTIONS, categoryAverages, chartPoints, emptyRatings, isIsoDate, outcome, overall, parseReviews, record, serializeReviews, trendSeries, trendSummary, validateReview, weakestCategory, type Review } from "@/tools/gameplay/review.logic";

const mk = (date: string, ratings: Partial<Review["ratings"]>, score: [number, number] = [13, 9], id = date): Review => ({
  id, date, map: "Mirage", startSide: "CT", scoreFor: score[0], scoreAgainst: score[1], ratings: { ...emptyRatings(3), ...ratings }, notes: "",
});

describe("validateReview", () => {
  it("accepts a complete review and trims text", () => {
    const v = validateReview({ date: "2026-12-01", map: "  Inferno ", startSide: "T", scoreFor: 13, scoreAgainst: 11, ratings: emptyRatings(4), notes: " Lost banana control\nin rounds 4-6 " }, "id1");
    if (!v.ok) throw new Error(v.errors.join());
    expect(v.review).toMatchObject({ id: "id1", map: "Inferno", startSide: "T", notes: "Lost banana control\nin rounds 4-6" });
  });
  it("lists every problem", () => {
    const v = validateReview({ date: "2026-02-30", map: "", startSide: "X", scoreFor: 13.5, scoreAgainst: -1, ratings: { crosshair: 6 } }, "x");
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.errors).toContain("Enter the match date.");
      expect(v.errors).toContain("Enter the map.");
      expect(v.errors.filter((e) => e.startsWith("Rate "))).toHaveLength(6);
    }
    expect(validateReview(null, "x").ok).toBe(false);
  });
  it("checks ISO dates strictly", () => {
    expect(isIsoDate("2026-12-06")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("06/12/2026")).toBe(false);
  });
});

describe("statistics", () => {
  const list = [
    mk("2026-11-03", { crosshair: 2, utility: 4, economy: 2 }, [9, 13]),
    mk("2026-11-01", { crosshair: 3, utility: 5, economy: 1 }, [13, 7]),
    mk("2026-11-05", { crosshair: 4, utility: 3, economy: 3 }, [12, 12]),
  ];
  it("averages each category", () => {
    const a = categoryAverages(list)!;
    expect(a.crosshair).toBeCloseTo(3, 10);
    expect(a.utility).toBeCloseTo(4, 10);
    expect(a.economy).toBeCloseTo(2, 10);
    expect(categoryAverages([])).toBeNull();
  });
  it("picks the weakest category and reports ties", () => {
    expect(weakestCategory(list)).toMatchObject({ id: "economy", label: "Economy decisions", average: 2, tiedWith: [] });
    expect(weakestCategory([mk("2026-11-01", {})])).toMatchObject({ id: "crosshair", tiedWith: ["utility", "trading", "communication", "economy", "positioning"] });
    expect(weakestCategory([])).toBeNull();
  });
  it("computes overall score, outcome and record", () => {
    expect(overall(list[0])).toBeCloseTo((2 + 4 + 3 + 3 + 2 + 3) / 6, 10);
    expect(list.map(outcome)).toEqual(["loss", "win", "draw"]);
    expect(record(list)).toEqual({ wins: 1, losses: 1, draws: 1 });
  });
  it("builds a date-ordered trend series", () => {
    expect(trendSeries(list, "crosshair").map((p) => [p.date, p.value])).toEqual([["2026-11-01", 3], ["2026-11-03", 2], ["2026-11-05", 4]]);
    expect(trendSeries(list)[0].value).toBeCloseTo((3 + 5 + 3 + 3 + 1 + 3) / 6, 10);
  });
  it("summarises the trend only with enough data", () => {
    const pts = [1, 2, 2, 3, 4, 4].map((value, i) => ({ date: `2026-11-0${i + 1}`, value, map: "x" }));
    expect(trendSummary(pts.slice(0, 5))).toBeNull();
    const s = trendSummary(pts)!;
    expect(s.direction).toBe("up");
    expect(s.change).toBeCloseTo(11 / 3 - 5 / 3, 10);
    expect(trendSummary(pts.map((p) => ({ ...p, value: 3 })))!.direction).toBe("flat");
    expect(trendSummary([...pts].reverse())!.direction).toBe("down");
  });
  it("maps chart points onto a fixed 1-5 scale", () => {
    const pad = { l: 10, r: 10, t: 10, b: 10 };
    const pts = chartPoints([{ date: "a", value: 1, map: "" }, { date: "b", value: 5, map: "" }, { date: "c", value: 3, map: "" }], 220, 120, pad);
    expect(pts).toEqual([{ x: 10, y: 110 }, { x: 110, y: 10 }, { x: 210, y: 60 }]);
    expect(chartPoints([{ date: "a", value: 9, map: "" }], 220, 120, pad)).toEqual([{ x: 110, y: 10 }]);
  });
  it("has a suggestion with links for every category", () => {
    for (const c of REVIEW_CATEGORIES) {
      expect(SUGGESTIONS[c.id].text.length).toBeGreaterThan(20);
      expect(SUGGESTIONS[c.id].links.length).toBeGreaterThan(0);
    }
  });
});

describe("import and export", () => {
  it("round-trips and sorts", () => {
    const list = [mk("2026-11-03", {}), mk("2026-11-01", { utility: 5 })];
    const r = parseReviews(serializeReviews(list));
    if (!r.ok) throw new Error(r.error);
    expect(r.reviews.map((x) => x.date)).toEqual(["2026-11-01", "2026-11-03"]);
    expect(r.reviews[0].ratings.utility).toBe(5);
    expect(r.skipped).toBe(0);
  });
  it("skips invalid rows, de-duplicates ids and rejects junk", () => {
    const r = parseReviews(JSON.stringify([mk("2026-11-01", {}, [13, 2], "same"), mk("2026-11-02", {}, [13, 2], "same"), { date: "nope" }, 5]));
    if (!r.ok) throw new Error(r.error);
    expect(r.reviews.map((x) => x.id)).toEqual(["same", "samex"]);
    expect(r.skipped).toBe(2);
    expect(parseReviews("not json").ok).toBe(false);
    expect(parseReviews('{"a":1}').ok).toBe(false);
  });
});
