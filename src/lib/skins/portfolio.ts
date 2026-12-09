/**
 * Private skin watchlist, wishlist, portfolio and price alerts. Every read and write is scoped by userId: one user can
 * never see or change another user's entries (a foreign id behaves exactly like a missing one: 404).
 */
import { z } from "zod";
import { db } from "../db";
import { HttpError } from "../session";
import { pricesFor } from "../prices";
import { holdingPL, summarise, type HoldingPL, type PortfolioSummary } from "./fees";
import { catalogFor } from "./catalog";

export const LIST_MAX = 200;
export const HOLDINGS_MAX = 500;
export const ALERTS_MAX = 25;
const MAX_CENTS = 100_000_000; // $1,000,000 per item is far above any CS2 item

const name = z.string().trim().min(2).max(200);
const cents = z.number().int().min(1).max(MAX_CENTS);

export const LIST_SCHEMA = z.object({ kind: z.enum(["watch", "wish"]), marketHashName: name, targetUsdCents: cents.nullable().optional(), note: z.string().trim().max(300).nullable().optional() }).strict();
export const HOLDING_SCHEMA = z.object({
  marketHashName: name,
  quantity: z.number().int().min(1).max(100_000),
  unitCostUsdCents: z.number().int().min(0).max(MAX_CENTS),
  acquiredAt: z.iso.date().nullable().optional(),
  soldAt: z.iso.date().nullable().optional(),
  saleUnitUsdCents: z.number().int().min(0).max(MAX_CENTS).nullable().optional(),
  saleFeesUsdCents: z.number().int().min(0).max(MAX_CENTS * 100).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
}).strict();
export const ALERT_SCHEMA = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("below"), marketHashName: name, thresholdUsdCents: cents, email: z.boolean().default(false) }).strict(),
  z.object({ kind: z.literal("above"), marketHashName: name, thresholdUsdCents: cents, email: z.boolean().default(false) }).strict(),
  z.object({ kind: z.literal("change"), marketHashName: name, pct: z.number().min(1).max(500), window: z.enum(["24h", "7d"]), direction: z.enum(["up", "down", "any"]), email: z.boolean().default(false) }).strict(),
  z.object({ kind: z.literal("wishlist"), listItemId: z.string().min(1).max(40), email: z.boolean().default(false) }).strict(),
]);

/** Only items the price list knows can be added: that is what "supported" means here. Returns the exact stored name. */
async function supportedName(n: string): Promise<string> {
  const exact = await db.itemPrice.findUnique({ where: { marketHashName: n }, select: { marketHashName: true } });
  if (exact) return exact.marketHashName;
  const ci = await db.itemPrice.findFirst({ where: { marketHashName: { equals: n, mode: "insensitive" } }, select: { marketHashName: true } });
  if (ci) return ci.marketHashName;
  throw new HttpError(400, "Unknown item. Choose a name from the suggestions (the exact Steam market name, e.g. “AK-47 | Redline (Field-Tested)”).", "unknown_item");
}

/** Autocomplete over the cached price list (names only; public data). */
export async function suggestNames(q: string, take = 12): Promise<{ name: string; cents: number | null }[]> {
  const t = q.trim().slice(0, 80);
  if (t.length < 2) return [];
  const rows = await db.itemPrice.findMany({ where: { marketHashName: { contains: t, mode: "insensitive" } }, orderBy: [{ quantity: "desc" }, { marketHashName: "asc" }], take, select: { marketHashName: true, suggestedUsdCents: true, minUsdCents: true } });
  return rows.map((r) => ({ name: r.marketHashName, cents: r.suggestedUsdCents ?? r.minUsdCents }));
}

/* ─────────────────────────────── Watchlist / wishlist ─────────────────────────────── */

export async function addListItem(userId: string, input: z.infer<typeof LIST_SCHEMA>) {
  const marketHashName = await supportedName(input.marketHashName);
  if ((await db.skinListItem.count({ where: { userId, kind: input.kind } })) >= LIST_MAX) throw new HttpError(409, `You can keep at most ${LIST_MAX} items on each list.`, "limit");
  const data = { targetUsdCents: input.kind === "wish" ? input.targetUsdCents ?? null : null, note: input.note || null };
  return db.skinListItem.upsert({ where: { userId_kind_marketHashName: { userId, kind: input.kind, marketHashName } }, create: { userId, kind: input.kind, marketHashName, ...data }, update: data });
}

export async function updateListTarget(userId: string, id: string, targetUsdCents: number | null) {
  const r = await db.skinListItem.updateMany({ where: { id, userId, kind: "wish" }, data: { targetUsdCents } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
  // A wishlist alert follows its target: re-arm it, or drop it when the target is cleared.
  if (targetUsdCents === null) await db.priceAlert.deleteMany({ where: { userId, listItemId: id } });
  else await db.priceAlert.updateMany({ where: { userId, listItemId: id }, data: { thresholdUsdCents: targetUsdCents, armed: true } });
}

export async function deleteListItem(userId: string, id: string) {
  const r = await db.skinListItem.deleteMany({ where: { id, userId } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

/* ─────────────────────────────────── Portfolio ─────────────────────────────────── */

const date = (d: string | null | undefined) => (d ? new Date(`${d}T00:00:00.000Z`) : null);

function holdingData(input: z.infer<typeof HOLDING_SCHEMA>) {
  const sold = !!input.soldAt;
  if (sold && (input.saleUnitUsdCents === null || input.saleUnitUsdCents === undefined)) throw new HttpError(400, "A sold entry needs the sale price per item.", "validation");
  return {
    quantity: input.quantity, unitCostUsdCents: input.unitCostUsdCents, acquiredAt: date(input.acquiredAt), soldAt: date(input.soldAt),
    saleUnitUsdCents: sold ? input.saleUnitUsdCents ?? null : null, saleFeesUsdCents: sold ? input.saleFeesUsdCents ?? null : null, note: input.note || null,
  };
}

export async function addHolding(userId: string, input: z.infer<typeof HOLDING_SCHEMA>) {
  const marketHashName = await supportedName(input.marketHashName);
  if ((await db.portfolioHolding.count({ where: { userId } })) >= HOLDINGS_MAX) throw new HttpError(409, `You can keep at most ${HOLDINGS_MAX} portfolio entries.`, "limit");
  return db.portfolioHolding.create({ data: { userId, marketHashName, ...holdingData(input) } });
}

export async function updateHolding(userId: string, id: string, input: z.infer<typeof HOLDING_SCHEMA>) {
  const marketHashName = await supportedName(input.marketHashName);
  const r = await db.portfolioHolding.updateMany({ where: { id, userId }, data: { marketHashName, ...holdingData(input) } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

export async function deleteHolding(userId: string, id: string) {
  const r = await db.portfolioHolding.deleteMany({ where: { id, userId } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

/* ─────────────────────────────────── Alerts ─────────────────────────────────── */

export async function addAlert(userId: string, input: z.infer<typeof ALERT_SCHEMA>) {
  if ((await db.priceAlert.count({ where: { userId } })) >= ALERTS_MAX) throw new HttpError(409, `You can have at most ${ALERTS_MAX} price alerts. Delete one first.`, "limit");
  if (input.kind === "wishlist") {
    const item = await db.skinListItem.findFirst({ where: { id: input.listItemId, userId, kind: "wish" } });
    if (!item) throw new HttpError(404, "Not found.", "not_found");
    if (item.targetUsdCents === null) throw new HttpError(400, "Set a target price on the wishlist item first.", "validation");
    if (await db.priceAlert.findFirst({ where: { userId, listItemId: item.id } })) throw new HttpError(409, "This wishlist item already has an alert.", "exists");
    return db.priceAlert.create({ data: { userId, kind: "wishlist", marketHashName: item.marketHashName, thresholdUsdCents: item.targetUsdCents, listItemId: item.id, email: input.email } });
  }
  const marketHashName = await supportedName(input.marketHashName);
  if (input.kind === "change") return db.priceAlert.create({ data: { userId, kind: "change", marketHashName, pct: input.pct, window: input.window, direction: input.direction, email: input.email } });
  return db.priceAlert.create({ data: { userId, kind: input.kind, marketHashName, thresholdUsdCents: input.thresholdUsdCents, email: input.email } });
}

export async function updateAlert(userId: string, id: string, patch: { active?: boolean; email?: boolean }) {
  const r = await db.priceAlert.updateMany({ where: { id, userId }, data: { ...(patch.active !== undefined ? { active: patch.active, armed: true } : {}), ...(patch.email !== undefined ? { email: patch.email } : {}) } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

export async function deleteAlert(userId: string, id: string) {
  const r = await db.priceAlert.deleteMany({ where: { id, userId } });
  if (!r.count) throw new HttpError(404, "Not found.", "not_found");
}

/** "Stop all price alert emails" (alerts stay active in the app). */
export async function disableAlertEmails(userId: string): Promise<number> {
  return (await db.priceAlert.updateMany({ where: { userId, email: true }, data: { email: false } })).count;
}

/* ─────────────────────────────────── View ─────────────────────────────────── */

export type HoldingView = { id: string; marketHashName: string; quantity: number; unitCostUsdCents: number; acquiredAt: string | null; soldAt: string | null; saleUnitUsdCents: number | null; saleFeesUsdCents: number | null; note: string | null; priceCents: number | null; pl: HoldingPL; path: string | null };
export type ListView = { id: string; kind: string; marketHashName: string; targetUsdCents: number | null; note: string | null; priceCents: number | null; minCents: number | null; reached: boolean; alertId: string | null; path: string | null; image: string | null };
export type AlertView = { id: string; kind: string; marketHashName: string; thresholdUsdCents: number | null; pct: number | null; window: string | null; direction: string | null; email: boolean; active: boolean; armed: boolean; lastFiredAt: string | null; lastValueCents: number | null; listItemId: string | null };

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export async function portfolioView(userId: string): Promise<{ lists: ListView[]; holdings: HoldingView[]; alerts: AlertView[]; summary: PortfolioSummary }> {
  const [lists, holdings, alerts] = await Promise.all([
    db.skinListItem.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, include: { alerts: { select: { id: true } } } }),
    db.portfolioHolding.findMany({ where: { userId }, orderBy: [{ soldAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }] }),
    db.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
  ]);
  const names = [...lists.map((l) => l.marketHashName), ...holdings.map((h) => h.marketHashName)];
  const [prices, mins, cat] = await Promise.all([
    pricesFor(names),
    db.itemPrice.findMany({ where: { marketHashName: { in: [...new Set(lists.map((l) => l.marketHashName))] } }, select: { marketHashName: true, minUsdCents: true } }),
    catalogFor(names),
  ]);
  const minBy = new Map(mins.map((m) => [m.marketHashName, m.minUsdCents]));
  const hv: HoldingView[] = holdings.map((h) => {
    const p = prices.get(h.marketHashName)?.cents ?? null;
    return { id: h.id, marketHashName: h.marketHashName, quantity: h.quantity, unitCostUsdCents: h.unitCostUsdCents, acquiredAt: iso(h.acquiredAt), soldAt: iso(h.soldAt), saleUnitUsdCents: h.saleUnitUsdCents, saleFeesUsdCents: h.saleFeesUsdCents, note: h.note, priceCents: p, pl: holdingPL(h, p), path: cat.get(h.marketHashName)?.path ?? null };
  });
  return {
    lists: lists.map((l) => {
      const p = prices.get(l.marketHashName)?.cents ?? null;
      const min = minBy.get(l.marketHashName) ?? null;
      const c = cat.get(l.marketHashName);
      return { id: l.id, kind: l.kind, marketHashName: l.marketHashName, targetUsdCents: l.targetUsdCents, note: l.note, priceCents: p, minCents: min, reached: l.targetUsdCents !== null && p !== null && p <= l.targetUsdCents, alertId: l.alerts[0]?.id ?? null, path: c?.path ?? null, image: c?.image ?? null };
    }),
    holdings: hv,
    alerts: alerts.map((a) => ({ id: a.id, kind: a.kind, marketHashName: a.marketHashName, thresholdUsdCents: a.thresholdUsdCents, pct: a.pct, window: a.window, direction: a.direction, email: a.email, active: a.active, armed: a.armed, lastFiredAt: a.lastFiredAt?.toISOString() ?? null, lastValueCents: a.lastValueCents, listItemId: a.listItemId })),
    summary: summarise(holdings.map((h) => ({ h, price: prices.get(h.marketHashName)?.cents ?? null }))),
  };
}
