import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { aiReferrals, breakdown, campaigns, checkoutFunnel, dailySeries, decayingPages, DIMENSIONS, errorsByKind, registrationsSeries, signupsByChannel, topSearches, type Dimension, channels, funnel, parseRange, pctChange, realtimeVisitors, reportFunnel, summary, toolUsage, zonedMidnightUtc, type Opts, type Win } from "@/lib/admin/analytics";

// Synthetic data lives in a window far in the past so it never mixes with other suites' rows.
const BASE = Date.UTC(2001, 2, 10, 12, 0, 0);
const at = (min: number) => new Date(BASE + min * 60_000);
const WIN: Win = { start: new Date(Date.UTC(2001, 2, 10)), end: new Date(Date.UTC(2001, 2, 11)) };
const DEF: Opts = { tz: "UTC", includeBots: false, includeStaff: false };
const TAG = "t-an-";
const RT = "t-anrt-";

async function clean() {
  await db.pageView.deleteMany({ where: { OR: [{ visitorHash: { startsWith: TAG } }, { visitorHash: { startsWith: RT } }] } });
  await db.event.deleteMany({ where: { visitorHash: { startsWith: TAG } } });
}

beforeAll(async () => {
  await clean();
  const pv = (visitorHash: string, min: number, path: string, extra: Record<string, unknown> = {}) => ({ visitorHash: TAG + visitorHash, ts: at(min), path, ...extra });
  await db.pageView.createMany({
    data: [
      pv("a", 0, "/report-cs2-player", { referrerHost: "www.google.com", device: "desktop" }),
      pv("a", 10, "/edpi-calculator", { device: "desktop" }),
      pv("a", 100, "/edpi-calculator", { device: "desktop" }), // > 30 min gap → second session
      pv("b", 5, "/report-cs2-player", { utmSource: "newsletter", utmMedium: "email", utmCampaign: "launch", device: "mobile" }),
      pv("bot", 6, "/report-cs2-player", { isBot: true }),
      pv("bot", 7, "/edpi-calculator", { isBot: true }),
      pv("staff", 8, "/report-cs2-player", { isStaff: true }),
    ],
  });
  await db.event.createMany({
    data: [
      { name: "report_profile_found", tool: "report-cs2-player", visitorHash: TAG + "a", ts: at(1) },
      { name: "report_profile_found", tool: "report-cs2-player", visitorHash: TAG + "b", ts: at(6) },
      { name: "report_profile_found", tool: "report-cs2-player", visitorHash: TAG + "staff", ts: at(9) },
      { name: "case_prepared", tool: "report-cs2-player", visitorHash: TAG + "a", ts: at(2) },
      { name: "tool_complete", tool: "edpi-calculator", visitorHash: TAG + "a", ts: at(11) },
    ],
  });
});
afterAll(async () => { await clean(); await db.$disconnect(); });

describe("admin analytics aggregation", () => {
  it("excludes bots and staff by default", async () => {
    const s = await summary(WIN, DEF);
    expect(s.pageviews).toBe(4);
    expect(s.visitors).toBe(2);
  });

  it("includes bots / staff only when asked", async () => {
    expect((await summary(WIN, { ...DEF, includeBots: true })).pageviews).toBe(6);
    expect((await summary(WIN, { ...DEF, includeStaff: true })).pageviews).toBe(5);
    const all = await summary(WIN, { tz: "UTC", includeBots: true, includeStaff: true });
    expect(all.pageviews).toBe(7);
    expect(all.visitors).toBe(4);
  });

  it("approximates sessions with a 30-minute inactivity gap", async () => {
    expect((await summary(WIN, DEF)).sessions).toBe(3); // a: 2 sessions, b: 1
  });

  it("breaks down pages and reports unavailable (not zero) for countries with no data", async () => {
    const pages = await breakdown("pages", WIN, DEF, 1, 25);
    expect(pages.rows.find((r) => r.key === "/edpi-calculator")).toMatchObject({ views: 2, visitors: 1 });
    expect(pages.rows.find((r) => r.key === "/report-cs2-player")).toMatchObject({ views: 2, visitors: 2 });
    expect(pages.total).toBe(2);
    const countries = await breakdown("countries", WIN, DEF, 1, 25);
    expect(countries.unavailable).toBeTruthy();
    expect(countries.rows).toHaveLength(0);
    const landing = await breakdown("landing", WIN, DEF, 1, 25);
    expect(landing.rows).toEqual([{ key: "/report-cs2-player", entries: 2 }]);
  });

  it("classifies channels from each visitor's first view", async () => {
    const c = await channels(WIN, DEF);
    expect(Object.fromEntries(c.map((x) => [x.channel, x.visitors]))).toEqual({ organic: 1, email: 1 });
  });

  it("computes tool completion rate from tool page views", async () => {
    const t = (await toolUsage(WIN, DEF)).find((x) => x.slug === "edpi-calculator")!;
    expect(t).toMatchObject({ views: 2, completions: 1, rate: 0.5 });
    const none = (await toolUsage(WIN, DEF)).find((x) => x.slug === "cm-360-calculator")!;
    expect(none.rate).toBeNull(); // no views → unavailable, not 0%
  });

  it("builds the report funnel without staff events", async () => {
    const f = await reportFunnel(WIN, DEF);
    expect(f.map((s) => s.count).slice(0, 3)).toEqual([2, 2, 1]);
    expect(f[2].fromPrev).toBe(0.5);
    const withStaff = await reportFunnel(WIN, { ...DEF, includeStaff: true });
    expect(withStaff.map((s) => s.count).slice(0, 3)).toEqual([3, 3, 1]);
  });
});

describe("every dashboard query executes against the schema", () => {
  it("runs all breakdowns, series and growth queries", async () => {
    const r = parseRange({ from: "2001-03-10", to: "2001-03-10", tz: "Europe/Berlin" }, new Date("2001-03-12T00:00:00Z"));
    for (const d of Object.keys(DIMENSIONS) as Dimension[]) {
      const t = await breakdown(d, WIN, DEF, 1, 10);
      expect(Array.isArray(t.rows), d).toBe(true);
      expect(typeof t.total, d).toBe("number");
    }
    const utm = await breakdown("utm", WIN, DEF, 1, 10);
    expect(utm.rows).toEqual([{ source: "newsletter", medium: "email", campaign: "launch", views: 1, visitors: 1 }]);
    const days = await dailySeries(WIN, DEF, "2001-03-10", 1);
    expect(days).toEqual([{ day: "2001-03-10", pageviews: 4, visitors: 2 }]);
    expect((await dailySeries(r.cur, r, r.from, r.days))[0].pageviews).toBe(4); // 12:00 UTC is still the 10th in Berlin
    expect(await registrationsSeries(WIN, DEF, "2001-03-10", 1)).toEqual([{ day: "2001-03-10", n: 0 }]);
    expect(await errorsByKind(WIN)).toEqual([]);
    expect(await topSearches(WIN, DEF)).toEqual([]);
    expect(await topSearches(WIN, DEF, true)).toEqual([]);
    expect(await aiReferrals(WIN, DEF)).toEqual([]);
    expect(await decayingPages(r)).toEqual([]);
    expect(await signupsByChannel(WIN)).toEqual([]);
    expect((await checkoutFunnel(WIN)).map((s) => s.count)).toEqual([0, 0, 0]);
    const c = await campaigns(WIN, DEF);
    expect(c).toEqual([{ source: "newsletter", medium: "email", campaign: "launch", visitors: 1, signups: 0, orders: 0, signupRate: 0, orderRate: null }]);
  });
});

describe("real-time visitors (5-minute active window)", () => {
  it("counts distinct visitors inside the window only, excluding bots and staff", async () => {
    const now = new Date();
    const before = await realtimeVisitors(undefined, now);
    const ago = (min: number) => new Date(now.getTime() - min * 60_000);
    await db.pageView.createMany({
      data: [
        { visitorHash: RT + "1", ts: ago(1), path: "/" },
        { visitorHash: RT + "1", ts: ago(2), path: "/tools" },
        { visitorHash: RT + "2", ts: ago(4), path: "/" },
        { visitorHash: RT + "old", ts: ago(6), path: "/" },
        { visitorHash: RT + "bot", ts: ago(1), path: "/", isBot: true },
        { visitorHash: RT + "staff", ts: ago(1), path: "/", isStaff: true },
      ],
    });
    expect((await realtimeVisitors(undefined, now)) - before).toBe(2);
    expect((await realtimeVisitors({ includeBots: true, includeStaff: true }, now)) - (before + 2)).toBeGreaterThanOrEqual(2);
  });
});

describe("funnel maths", () => {
  it("computes step and overall conversion and drop-off", () => {
    const f = funnel([{ label: "a", count: 200 }, { label: "b", count: 50 }, { label: "c", count: 10 }]);
    expect(f[0]).toMatchObject({ fromPrev: null, fromFirst: null, dropPrev: null });
    expect(f[1]).toMatchObject({ fromPrev: 0.25, fromFirst: 0.25, dropPrev: 150 });
    expect(f[2]).toMatchObject({ fromPrev: 0.2, fromFirst: 0.05, dropPrev: 40 });
  });
  it("returns null (unavailable) rather than 0% when the denominator is zero", () => {
    const f = funnel([{ label: "a", count: 0 }, { label: "b", count: 0 }]);
    expect(f[1].fromPrev).toBeNull();
    expect(f[1].fromFirst).toBeNull();
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(15, 10)).toBe(0.5);
  });
});

describe("range parsing", () => {
  it("defaults to 28 days in UTC with an equal previous period", () => {
    const r = parseRange({}, new Date("2026-12-06T10:00:00Z"));
    expect(r).toMatchObject({ preset: "28d", tz: "UTC", from: "2026-11-09", to: "2026-12-06", days: 28, includeBots: false, includeStaff: false });
    expect(r.cur.end.toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(r.prev.end).toEqual(r.cur.start);
    expect(r.cur.start.getTime() - r.prev.start.getTime()).toBe(28 * 86400_000);
  });
  it("applies the time zone to day boundaries and rejects unknown zones", () => {
    expect(zonedMidnightUtc("2026-07-01", "Europe/Berlin").toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(zonedMidnightUtc("2026-12-01", "America/New_York").toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(parseRange({ tz: "Mars/Olympus" }).tz).toBe("UTC");
    const r = parseRange({ from: "2026-12-01", to: "2026-12-03", tz: "Europe/Berlin" }, new Date("2026-12-06T10:00:00Z"));
    expect(r).toMatchObject({ preset: "custom", days: 3 });
    expect(r.cur.start.toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });
});
