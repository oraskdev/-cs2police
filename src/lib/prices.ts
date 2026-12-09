import { Prisma } from "@prisma/client";
import { db } from "./db";
import { providerFetch } from "./usage";

/** Skinport public item list (no key). Skinport caches it for 5 minutes and allows 8 requests per 5 minutes. */
const SKINPORT_ITEMS = "https://api.skinport.com/v1/items?app_id=730&currency=USD";
const FRESHNESS_KEY = "prices.skinport.last";
export const PRICE_STALE_MS = 6 * 3600_000;
const MAX_CENTS = 2_000_000_000;

export type PriceRow = { marketHashName: string; suggestedUsdCents: number | null; minUsdCents: number | null; quantity: number; itemPage: string | null; medianUsdCents?: number | null };

/** Decimal USD → integer cents. Anything that is not a finite, positive number is "no price". */
export function toCents(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  const c = Math.round(v * 100);
  return c > MAX_CENTS ? null : c;
}

export function parseSkinportItems(body: unknown): PriceRow[] {
  if (!Array.isArray(body)) return [];
  const out = new Map<string, PriceRow>();
  for (const raw of body) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const name = typeof r.market_hash_name === "string" ? r.market_hash_name.trim() : "";
    if (!name || name.length > 300) continue;
    const page = typeof r.item_page === "string" && r.item_page.startsWith("https://skinport.com/") && r.item_page.length <= 400 ? r.item_page : null;
    const q = typeof r.quantity === "number" && Number.isFinite(r.quantity) && r.quantity > 0 ? Math.min(Math.floor(r.quantity), 2_000_000_000) : 0;
    out.set(name, { marketHashName: name, suggestedUsdCents: toCents(r.suggested_price), minUsdCents: toCents(r.min_price), quantity: q, itemPage: page });
    const median = toCents(r.median_price);
    if (median !== null) out.get(name)!.medianUsdCents = median;
  }
  return [...out.values()];
}

/** One INSERT … ON CONFLICT per chunk of 1,000 rows. */
export async function upsertPrices(rows: PriceRow[], now = new Date()): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += 1000) {
    const values = rows.slice(i, i + 1000).map((p) => Prisma.sql`(${p.marketHashName}, ${p.suggestedUsdCents}::int, ${p.minUsdCents}::int, ${p.quantity}::int, ${p.itemPage}, ${p.medianUsdCents ?? null}::int, ${now})`);
    n += await db.$executeRaw`
      INSERT INTO "ItemPrice" ("marketHashName", "suggestedUsdCents", "minUsdCents", "quantity", "itemPage", "medianUsdCents", "updatedAt")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("marketHashName") DO UPDATE SET
        "suggestedUsdCents" = EXCLUDED."suggestedUsdCents", "minUsdCents" = EXCLUDED."minUsdCents",
        "quantity" = EXCLUDED."quantity", "itemPage" = EXCLUDED."itemPage", "medianUsdCents" = EXCLUDED."medianUsdCents", "updatedAt" = EXCLUDED."updatedAt"`;
  }
  return n;
}

/**
 * Fetches the Skinport list once and stores it. A suspiciously short list is rejected so a broken answer never
 * replaces good prices or counts as "fresh".
 */
export async function refreshPrices(opts: { minItems?: number } = {}): Promise<{ items: number; removed: number }> {
  const res = await providerFetch("skinport", SKINPORT_ITEMS, { headers: { "Accept-Encoding": "br", Accept: "application/json" } }, { timeoutMs: 30_000, retries: 0 });
  if (!res.ok) throw new Error(`skinport HTTP ${res.status}`);
  const rows = parseSkinportItems(await res.json());
  if (rows.length < (opts.minItems ?? 1000)) throw new Error(`skinport returned only ${rows.length} items`);
  const now = new Date();
  await upsertPrices(rows, now);
  // Items Skinport has not listed for a week no longer have a current price.
  const removed = await db.itemPrice.deleteMany({ where: { updatedAt: { lt: new Date(now.getTime() - 7 * 86400_000) } } });
  const value = { at: now.toISOString(), items: rows.length };
  await db.setting.upsert({ where: { key: FRESHNESS_KEY }, create: { key: FRESHNESS_KEY, value }, update: { value } });
  return { items: rows.length, removed: removed.count };
}

export type PriceStatus = { asOf: Date | null; items: number; stale: boolean };

/** When prices were last refreshed successfully. `asOf === null` means prices have never been loaded. */
export async function priceStatus(now = Date.now()): Promise<PriceStatus> {
  const row = await db.setting.findUnique({ where: { key: FRESHNESS_KEY } });
  const v = row?.value as { at?: string; items?: number } | undefined;
  const asOf = v?.at && !Number.isNaN(Date.parse(v.at)) ? new Date(v.at) : null;
  return { asOf, items: typeof v?.items === "number" ? v.items : 0, stale: !asOf || now - asOf.getTime() > PRICE_STALE_MS };
}

export type Price = { cents: number; page: string | null };

/** Effective unit price per name: the suggested price, or the minimum listing price when there is no suggested price. */
export async function pricesFor(names: string[]): Promise<Map<string, Price>> {
  const out = new Map<string, Price>();
  const uniq = [...new Set(names)];
  for (let i = 0; i < uniq.length; i += 5000) {
    const rows = await db.itemPrice.findMany({ where: { marketHashName: { in: uniq.slice(i, i + 5000) } } });
    for (const r of rows) {
      const cents = r.suggestedUsdCents ?? r.minUsdCents;
      if (cents !== null) out.set(r.marketHashName, { cents, page: r.itemPage });
    }
  }
  return out;
}
