import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { gscClient, searchRange } from "./admin/gsc";
import type { GscRow } from "./admin/gsc-core";
import { contentGaps, decliningPages, deviceSplit, emergingQueries, linkOpportunities, positionBand, siteSearchSummary, toP, toQ, toQP } from "./seo-growth";

const DAY = 86_400_000;
const TTL = 6 * 3600_000;
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
const pathOf = (url: string) => { try { return new URL(url).pathname || "/"; } catch { return url; } };

type Raw = { fetchedAt: string; windows: { cur: [string, string]; prev: [string, string]; recent: [string, string]; earlier: [string, string] }; q7: GscRow[]; q21: GscRow[]; qp: GscRow[]; p: GscRow[]; pPrev: GscRow[]; dev: GscRow[] };

/** Fetches (or reads the 6-hour cache of) the Search Console slices the growth page needs. */
async function load(force: boolean): Promise<Raw | { error: string } | null> {
  const key = "growth:v1";
  if (!force) {
    const c = await db.gscCache.findUnique({ where: { key } });
    if (c && Date.now() - c.fetchedAt.getTime() < TTL) return c.data as unknown as Raw;
  }
  const client = await gscClient().catch(() => null);
  if (!client) return null;
  const end = Date.now() - DAY; // yesterday (today has no data)
  const w = {
    cur: [ymd(end - 27 * DAY), ymd(end)] as [string, string],
    prev: [ymd(end - 55 * DAY), ymd(end - 28 * DAY)] as [string, string],
    recent: [ymd(end - 6 * DAY), ymd(end)] as [string, string],
    earlier: [ymd(end - 27 * DAY), ymd(end - 7 * DAY)] as [string, string],
  };
  try {
    const [q7, q21, qp, p, pPrev, dev] = await Promise.all([
      searchRange(client, ["query"], ...w.recent, 2000),
      searchRange(client, ["query"], ...w.earlier, 5000),
      searchRange(client, ["query", "page"], ...w.cur, 5000),
      searchRange(client, ["page"], ...w.cur, 2000),
      searchRange(client, ["page"], ...w.prev, 2000),
      searchRange(client, ["device"], ...w.cur, 10),
    ]);
    const raw: Raw = { fetchedAt: new Date().toISOString(), windows: w, q7, q21, qp, p, pPrev, dev };
    await db.gscCache.upsert({ where: { key }, create: { key, data: raw as unknown as Prisma.InputJsonValue }, update: { data: raw as unknown as Prisma.InputJsonValue, fetchedAt: new Date() } });
    return raw;
  } catch (e) {
    return { error: e instanceof Error ? e.message.slice(0, 300) : "Search Console request failed" };
  }
}

export async function growthReport(opts: { force?: boolean } = {}) {
  const [raw, audited, searches] = await Promise.all([
    load(!!opts.force),
    db.seoUrlStatus.findMany({ where: { inSitemap: true }, select: { path: true, title: true, links: true } }),
    db.event.findMany({ where: { name: { in: ["site_search", "search"] }, ts: { gte: new Date(Date.now() - 28 * DAY) } }, select: { props: true }, take: 20_000 }),
  ]);
  const site = siteSearchSummary(searches);
  if (!raw || "error" in raw) return { gsc: raw ? { error: raw.error } : null, site } as const;
  const qp = toQP(raw.qp, pathOf);
  const top = new Map<string, { q: string; impr: number }>();
  for (const r of qp) { const t = top.get(r.path); if (!t || r.impressions > t.impr) top.set(r.path, { q: r.query, impr: r.impressions }); }
  const pages = toP(raw.p, pathOf);
  // Tools people find through Google: tool pages ranked by impressions.
  const toolPaths = new Set(audited.map((a) => a.path));
  return {
    gsc: {
      fetchedAt: raw.fetchedAt,
      windows: raw.windows,
      emerging: emergingQueries(toQ(raw.q7), toQ(raw.q21), 7, 21).slice(0, 40),
      band: positionBand(qp).slice(0, 60),
      declining: decliningPages(pages, toP(raw.pPrev, pathOf)).slice(0, 30),
      gaps: contentGaps(qp, audited).slice(0, 40),
      links: linkOpportunities(pages, audited, new Map([...top].map(([k, v]) => [k, v.q]))).slice(0, 30),
      devices: deviceSplit(raw.dev),
      topPages: pages.filter((p) => toolPaths.has(p.path)).sort((a, b) => b.impressions - a.impressions).slice(0, 20),
    },
    site,
  } as const;
}
