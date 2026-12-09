/**
 * Daily price history. Once per UTC day the cached Skinport prices (ItemPrice, refreshed by `prices.refresh`) are
 * recorded: a compact PriceSnapshot row per tracked item per day, plus one gzipped archive of the full list.
 * No extra provider request is ever made here.
 *
 * Safety rules:
 * - Nothing is written while the cached price list is stale (the last refresh failed or never ran), so a failed or
 *   empty provider answer can never become a "price" in the history.
 * - Only rows refreshed by the latest successful refresh and with at least one price are copied.
 * - The first successful write of a day wins (ON CONFLICT DO NOTHING): running the job twice changes nothing.
 */
import { Prisma } from "@prisma/client";
import { db } from "../db";
import { gzipSync, gunzipSync } from "node:zlib";
import { priceStatus } from "../prices";
import { getSetting } from "../settings";

export const SNAPSHOT_RETENTION_DAYS = 400;
/** Per-item rows are kept for every day in this window, then only one per week (Mondays) up to the retention limit. */
export const DAILY_WINDOW_DAYS = 90;
/** Compressed whole-day archives are cheap (a few hundred KB) and kept longer. */
export const ARCHIVE_RETENTION_DAYS = 730;
/** A price chart is only shown once this many distinct days are recorded. */
export const MIN_CHART_DAYS = 7;
const LAST_KEY = "prices.snapshot.last";

export const utcDay = (d: Date | number = Date.now()): string => new Date(d).toISOString().slice(0, 10);
const dayDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const addDays = (day: string, n: number): string => utcDay(dayDate(day).getTime() + n * 86400_000);

export type SnapshotResult = { day: string; written: number; archived: number; pruned: number; thinned: number } | { skipped: string };

/** Archive rows: [marketHashName, minUsdCents, suggestedUsdCents, medianUsdCents, quantity]. */
export type ArchiveRow = [string, number | null, number | null, number | null, number];
export const packArchive = (rows: ArchiveRow[]): Uint8Array<ArrayBuffer> => new Uint8Array(gzipSync(Buffer.from(JSON.stringify(rows))));
export const unpackArchive = (data: Uint8Array): ArchiveRow[] => JSON.parse(gunzipSync(data).toString("utf8")) as ArchiveRow[];

/**
 * Per-item rows are written for items worth at least `prices.history_min_cents` (default $5) and for every item a
 * user follows (wishlist/watchlist, portfolio, price alert), whatever its price. Every priced item still goes into
 * the compressed day archive, so nothing is lost; this only bounds database growth (~37k items a day otherwise).
 */
export async function snapshotPrices(now = new Date()): Promise<SnapshotResult> {
  const ps = await priceStatus(now.getTime());
  if (!ps.asOf) return { skipped: "prices have never been loaded" };
  if (ps.stale) return { skipped: "cached prices are stale (last refresh failed); nothing recorded" };
  const day = utcDay(now);
  // Rows written by the latest successful refresh carry exactly its timestamp; allow a little slack.
  const since = new Date(ps.asOf.getTime() - 60_000);
  const minCents = Math.max(0, Number(await getSetting("prices.history_min_cents")) || 0);
  const written = await db.$executeRaw`
    INSERT INTO "PriceSnapshot" ("marketHashName", "day", "source", "currency", "minUsdCents", "suggestedUsdCents", "medianUsdCents", "quantity", "createdAt")
    SELECT p."marketHashName", ${dayDate(day)}::date, 'skinport', 'USD', p."minUsdCents", p."suggestedUsdCents", p."medianUsdCents", p."quantity", ${now}
    FROM "ItemPrice" p
    WHERE p."updatedAt" >= ${since} AND (p."suggestedUsdCents" IS NOT NULL OR p."minUsdCents" IS NOT NULL)
      AND (COALESCE(p."suggestedUsdCents", p."minUsdCents") >= ${minCents}
        OR EXISTS (SELECT 1 FROM "SkinListItem" w WHERE w."marketHashName" = p."marketHashName")
        OR EXISTS (SELECT 1 FROM "PortfolioHolding" h WHERE h."marketHashName" = p."marketHashName")
        OR EXISTS (SELECT 1 FROM "PriceAlert" a WHERE a."marketHashName" = p."marketHashName"))
    ON CONFLICT ("marketHashName", "day", "source") DO NOTHING`;

  let archived = 0;
  const existing = await db.priceDayArchive.findUnique({ where: { day_source: { day: dayDate(day), source: "skinport" } }, select: { itemCount: true } });
  if (!existing) {
    const all = await db.itemPrice.findMany({
      where: { updatedAt: { gte: since }, OR: [{ suggestedUsdCents: { not: null } }, { minUsdCents: { not: null } }] },
      select: { marketHashName: true, minUsdCents: true, suggestedUsdCents: true, medianUsdCents: true, quantity: true },
      orderBy: { marketHashName: "asc" },
    });
    if (all.length) {
      const rows: ArchiveRow[] = all.map((r) => [r.marketHashName, r.minUsdCents, r.suggestedUsdCents, r.medianUsdCents, r.quantity]);
      await db.priceDayArchive.createMany({ data: [{ day: dayDate(day), source: "skinport", itemCount: rows.length, data: packArchive(rows), createdAt: now }], skipDuplicates: true });
      archived = rows.length;
    }
  }

  const pruned = await db.priceSnapshot.deleteMany({ where: { day: { lt: dayDate(addDays(day, -SNAPSHOT_RETENTION_DAYS)) } } });
  // Older than the daily window: keep Mondays only (ISODOW 1), so long-range charts keep a weekly point.
  const thinned = await db.$executeRaw`
    DELETE FROM "PriceSnapshot" WHERE "day" < ${dayDate(addDays(day, -DAILY_WINDOW_DAYS))}::date AND EXTRACT(ISODOW FROM "day") <> 1`;
  await db.priceDayArchive.deleteMany({ where: { day: { lt: dayDate(addDays(day, -ARCHIVE_RETENTION_DAYS)) } } });
  // Only a run that wrote rows is recorded; later no-op runs on the same day keep its count.
  if (written > 0 || archived > 0) {
    const value = { day, written, archived, at: now.toISOString() };
    await db.setting.upsert({ where: { key: LAST_KEY }, create: { key: LAST_KEY, value }, update: { value } });
  }
  return { day, written, archived, pruned: pruned.count, thinned };
}

/** One item's price on each archived day (for exports or restoring per-item history later). */
export async function archivedHistory(name: string, days = 90, now = Date.now()): Promise<{ day: string; row: ArchiveRow }[]> {
  const archives = await db.priceDayArchive.findMany({ where: { source: "skinport", day: { gte: dayDate(addDays(utcDay(now), -days)) } }, orderBy: { day: "asc" } });
  return archives.flatMap((a) => {
    const row = unpackArchive(a.data).find((r) => r[0] === name);
    return row ? [{ day: utcDay(a.day), row }] : [];
  });
}

export type HistoryPoint = { day: string; cents: number; minCents: number | null; suggestedCents: number | null; medianCents: number | null; quantity: number };

/** Effective daily price: the suggested price, else the lowest listing (same rule as current prices). */
const eff = (s: number | null, m: number | null) => s ?? m;

export async function priceHistory(name: string, days = SNAPSHOT_RETENTION_DAYS, now = Date.now()): Promise<HistoryPoint[]> {
  const rows = await db.priceSnapshot.findMany({ where: { marketHashName: name, source: "skinport", day: { gte: dayDate(addDays(utcDay(now), -days)) } }, orderBy: { day: "asc" } });
  return rows.flatMap((r) => {
    const cents = eff(r.suggestedUsdCents, r.minUsdCents);
    return cents === null ? [] : [{ day: utcDay(r.day), cents, minCents: r.minUsdCents, suggestedCents: r.suggestedUsdCents, medianCents: r.medianUsdCents, quantity: r.quantity }];
  });
}

/** Number of recorded days per name (used to decide whether a chart is worth showing). */
export async function historyDayCounts(names: string[]): Promise<Map<string, number>> {
  if (!names.length) return new Map();
  const rows = await db.priceSnapshot.groupBy({ by: ["marketHashName"], where: { marketHashName: { in: names }, source: "skinport" }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.marketHashName, r._count._all]));
}

/**
 * Effective price per name on a past UTC day: the snapshot of that day, or the closest earlier one up to two days
 * before it (one missed run should not silently disable % change alerts). Missing = no comparison possible.
 */
export async function pricesOnDay(names: string[], day: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const uniq = [...new Set(names)];
  if (!uniq.length) return out;
  const rows = await db.$queryRaw<{ marketHashName: string; suggestedUsdCents: number | null; minUsdCents: number | null }[]>`
    SELECT DISTINCT ON ("marketHashName") "marketHashName", "suggestedUsdCents", "minUsdCents"
    FROM "PriceSnapshot"
    WHERE "source" = 'skinport' AND "marketHashName" IN (${Prisma.join(uniq)})
      AND "day" <= ${dayDate(day)}::date AND "day" >= ${dayDate(addDays(day, -2))}::date
    ORDER BY "marketHashName", "day" DESC`;
  for (const r of rows) { const c = eff(r.suggestedUsdCents, r.minUsdCents); if (c !== null) out.set(r.marketHashName, c); }
  return out;
}

export async function lastSnapshot(): Promise<{ day: string; written: number } | null> {
  const row = await db.setting.findUnique({ where: { key: LAST_KEY } });
  const v = row?.value as { day?: string; written?: number } | undefined;
  return v?.day ? { day: v.day, written: v.written ?? 0 } : null;
}
