import { describe, expect, it } from "vitest";
import { dailySearchSummary } from "@/lib/admin/daily-search";

const row = (key: string, impressions: number, clicks: number) => ({
  keys: [key], impressions, clicks, ctr: clicks / impressions, position: 12,
});

describe("daily search reporting", () => {
  const today = row("2026-12-10", 1000, 10);
  const yesterday = row("2026-12-09", 800, 8);
  it("keeps property totals independent from page rows and orders zero-click pages by impressions", () => {
    const result = dailySearchSummary([yesterday, today], [row("/small", 2, 0), row("/clicks", 500, 3), row("/large", 80, 0)], "2026-12-12");
    expect(result?.date).toBe("2026-12-10");
    expect(result?.current).toMatchObject({ impressions: 1000, clicks: 10, ctr: 0.01 });
    expect(result?.previous?.impressions).toBe(800);
    expect(result?.opportunities.map((r) => r.url)).toEqual(["/large", "/small"]);
  });

  it("keeps missing data distinct from measured zero clicks", () => {
    expect(dailySearchSummary([], [], "2026-12-12")).toBeNull();
    const report = dailySearchSummary([today, row("2026-12-08", 700, 0)], [], "2026-12-12");
    expect(report?.previous).toBeNull();
    expect(report?.opportunities).toEqual([]);
  });
});
