import { db } from "@/lib/db";
import { gscClient, gscSiteUrl, searchRange } from "./gsc";
import type { GscRow } from "./gsc-core";

const dayMs = 86_400_000;
const key = (site: string) => "seo.daily_search." + site;

function latestReportingDay(days: GscRow[]) {
  return days.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.keys?.[0] ?? ""))
    .sort((a, b) => b.keys![0].localeCompare(a.keys![0]))[0];
}

export function dailySearchSummary(days: GscRow[], pages: GscRow[], checkedAt: string) {
  const current = latestReportingDay(days);
  if (!current) return null;
  const date = current.keys![0];
  const previousDate = new Date(Date.parse(date) - dayMs).toISOString().slice(0, 10);
  const previous = days.find((r) => r.keys?.[0] === previousDate);
  const totals = (r: GscRow) => ({ impressions: r.impressions, clicks: r.clicks, ctr: r.ctr, position: r.position });
  const opportunities = pages.filter((p) => p.keys?.[0] && p.clicks === 0 && p.impressions > 0)
    .sort((a, b) => b.impressions - a.impressions || a.keys![0].localeCompare(b.keys![0]))
    .slice(0, 5).map((p) => ({ url: p.keys![0], impressions: p.impressions, position: p.position }));
  return { date, checkedAt, current: totals(current), previous: previous ? totals(previous) : null, opportunities };
}

export async function refreshDailySearchSummary() {
  const c = await gscClient();
  if (!c) return { skipped: "Search Console is not configured" };
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const start = new Date(now.getTime() - 14 * dayMs).toISOString().slice(0, 10);
  const days = await searchRange(c, ["date"], start, end, 15, "final");
  const date = latestReportingDay(days)?.keys?.[0];
  if (!date) return { skipped: "No finalized search data in the last two weeks" };
  const pages = await searchRange(c, ["page"], date, date, 25000, "final");
  const summary = dailySearchSummary(days, pages, now.toISOString())!;
  const opportunities = await Promise.all(summary.opportunities.map(async (page) => {
    const rows = await searchRange(c, ["query"], date, date, 25000, "final", page.url).catch(() => []);
    const queries = rows.filter((r) => r.keys?.[0]).sort((a, b) => b.impressions - a.impressions).slice(0, 3)
      .map((r) => ({ term: r.keys![0], impressions: r.impressions, position: r.position }));
    return { ...page, queries };
  }));
  const report = { ...summary, opportunities };
  await db.setting.upsert({ where: { key: key(c.siteUrl) }, create: { key: key(c.siteUrl), value: report }, update: { value: report } });
  return { date, pagesReported: pages.length };
}

export async function latestDailySearch() {
  const record = await db.setting.findUnique({ where: { key: key(gscSiteUrl()) }, select: { value: true } });
  type Summary = NonNullable<ReturnType<typeof dailySearchSummary>>;
  type Opportunity = Summary["opportunities"][number] & { queries?: { term: string; impressions: number; position: number }[] };
  return record?.value as (Omit<Summary, "opportunities"> & { opportunities: Opportunity[] }) | undefined;
}
