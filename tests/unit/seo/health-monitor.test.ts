import { beforeEach, expect, it, vi } from "vitest";
import { databaseWatch, googleWatch, searchHealth } from "@/lib/jobs/health-monitor";
import { searchRange } from "@/lib/admin/gsc";

vi.mock("@/lib/admin/gsc", () => ({
  gscClient: async () => ({ siteUrl: "https://cs2police.com/" }),
  searchRange: vi.fn(),
  sitemapStatus: async () => [],
}));

const row = (day: number, impressions: number, position = 10) => ({
  keys: ["2026-12-" + day], clicks: 4, impressions, position, ctr: .02,
});
const now = Date.parse("2026-12-22T12:00:00Z");
beforeEach(() => vi.clearAllMocks());

it("distinguishes an unreported day and zero impressions and ignores a tiny baseline", () => {
  expect(searchHealth([], now, 0).current).toBeNull();
  expect(searchHealth([row(13, 500)], now, 0).alerts).toContain("Final Google data missing or over four days old");
  expect(searchHealth([row(13, 100), row(20, 0)], now, 0).alerts).toEqual(["One day: impressions down at least 50%"]);
  expect(searchHealth([row(13, 10), row(20, 2, 45)], now, 0).alerts).toEqual([]);
  expect(searchHealth([row(12, 100), row(20, 20)], now, 0).weekAgo).toBeNull();
});

it("flags rank losses, sitemap errors and multi-day falls even if the latest day is level", () => {
  const result = searchHealth([row(11, 500), row(12, 500), row(13, 200), row(18, 30), row(19, 40), row(20, 200, 15)], now, 1);
  expect(result.alerts).toContain("One day: average position worsened by at least five places");
  expect(result.alerts).toContain("Google reports sitemap errors");
  expect(result.alerts).toContain("Three days: Impressions down at least 50%");
});

it("deduplicates confirmed outages, retries failed sends, and reports recovery", async () => {
  const check = vi.fn().mockResolvedValue(false);
  const mail = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const tick = databaseWatch(check, mail, async () => {});
  await tick(); await tick(); await tick();
  expect(mail).toHaveBeenCalledTimes(2);
  expect(mail.mock.calls[0][0]).toBe(mail.mock.calls[1][0]);
  check.mockResolvedValue(true);
  await tick(); await tick();
  expect(mail).toHaveBeenCalledTimes(3);
  expect(mail.mock.calls[2][1]).toContain("responding again");
});

it("does not page on a single transient probe failure", async () => {
  const mail = vi.fn();
  const tick = databaseWatch(vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true), mail, async () => {});
  await tick();
  expect(mail).not.toHaveBeenCalled();
});

it("reads final property totals and avoids repeating identical alerts", async () => {
  const mail = vi.fn().mockResolvedValue(true);
  const run = googleWatch(mail);
  vi.mocked(searchRange).mockResolvedValue([row(13, 300), row(20, 30)]);
  await run(); await run();
  expect(searchRange).toHaveBeenCalledWith(expect.anything(), ["date"], expect.any(String), expect.any(String), 15, "final");
  expect(mail).toHaveBeenCalledTimes(1);
  vi.mocked(searchRange).mockRejectedValue(new Error("secret error"));
  await run(); await run();
  expect(mail).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(mail.mock.calls)).not.toContain("secret error");
});
