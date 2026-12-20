import { expect, test } from "vitest";
import { newsCalendarGaps, dailyArtEligible } from "@/lib/news-edition";

test("reports skipped and short editions even when the next issue exists", () => {
  const files = new Map([
    ["2026-12-12.json", ["first", "first"]],
    ["2026-12-12-supplement-1.json", ["second"]],
    ["2026-12-13-feature.json", ["extra"]],
    ["2026-12-14.json", Array.from({ length: 15 }, (_, i) => String(i))],
  ]);
  expect(newsCalendarGaps(files, "2026-12-14")).toEqual([
    { day: "2026-12-12", count: 2, needed: 13, missingFile: false },
    { day: "2026-12-13", count: 0, needed: 15, missingFile: true },
  ]);
  expect(() => newsCalendarGaps(files, "2027-02-29")).toThrow();
  expect(dailyArtEligible("2026-12-12-supplement-1.json", new Date("2026-12-12"))).toBe(false);
});
