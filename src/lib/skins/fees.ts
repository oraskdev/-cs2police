/**
 * Market fee and profit/loss maths. Pure functions in integer USD cents, safe to import in the browser.
 *
 * Steam Community Market (CS2), as implemented in Steam's own market JavaScript (economy_common.js):
 * - Steam transaction fee: 5% of the amount the seller receives, at least $0.01, rounded down.
 * - CS2 game (publisher) fee: 10% of the amount the seller receives, at least $0.01, rounded down.
 * - Buyer pays = seller receives + Steam fee + game fee (about 15% on top; about 13% of the buyer's price).
 * Fees are computed per item on the seller's amount, so the effective percentage on cheap items is higher.
 */

export const STEAM_FEE_RATE = 0.05;
export const CS2_GAME_FEE_RATE = 0.10;
const MIN_FEE = 1;

export type SteamFees = { sellerReceives: number; steamFee: number; gameFee: number; buyerPays: number };

/** From what the seller should receive to what the buyer pays. */
export function steamFeesFromReceived(receivedCents: number): SteamFees {
  const r = Math.max(1, Math.floor(receivedCents));
  const steamFee = Math.max(MIN_FEE, Math.floor(r * STEAM_FEE_RATE));
  const gameFee = Math.max(MIN_FEE, Math.floor(r * CS2_GAME_FEE_RATE));
  return { sellerReceives: r, steamFee, gameFee, buyerPays: r + steamFee + gameFee };
}

/**
 * From the buyer's price to what the seller receives: the largest received amount whose buyer price does not exceed
 * the given price (the same search Steam's listing dialog performs). Below $0.03 nothing can be listed: null.
 */
export function steamFeesFromBuyerPrice(buyerCents: number): SteamFees | null {
  const b = Math.floor(buyerCents);
  if (!Number.isFinite(b) || b < 3) return null;
  let r = Math.max(1, Math.floor(b / (1 + STEAM_FEE_RATE + CS2_GAME_FEE_RATE)));
  while (r > 1 && steamFeesFromReceived(r).buyerPays > b) r--;
  while (steamFeesFromReceived(r + 1).buyerPays <= b) r++;
  return steamFeesFromReceived(r);
}

/* ─────────────────────────────── Portfolio P/L ─────────────────────────────── */

export type HoldingInput = { quantity: number; unitCostUsdCents: number; soldAt: Date | string | null; saleUnitUsdCents: number | null; saleFeesUsdCents: number | null };

export type HoldingPL =
  | { status: "sold"; costCents: number; proceedsCents: number; realizedCents: number }
  | { status: "open"; costCents: number; valueCents: number | null; unrealizedCents: number | null };

/**
 * Sold entry: realized = quantity × sale price − sale fees − quantity × unit cost.
 * Open entry: unrealized = quantity × current reference price − quantity × unit cost; null when there is no price.
 */
export function holdingPL(h: HoldingInput, unitPriceCents: number | null): HoldingPL {
  const costCents = h.quantity * h.unitCostUsdCents;
  if (h.soldAt && h.saleUnitUsdCents !== null) {
    const proceedsCents = h.quantity * h.saleUnitUsdCents - (h.saleFeesUsdCents ?? 0);
    return { status: "sold", costCents, proceedsCents, realizedCents: proceedsCents - costCents };
  }
  if (unitPriceCents === null) return { status: "open", costCents, valueCents: null, unrealizedCents: null };
  const valueCents = h.quantity * unitPriceCents;
  return { status: "open", costCents, valueCents, unrealizedCents: valueCents - costCents };
}

export type PortfolioSummary = {
  openCostCents: number; openValueCents: number; unrealizedCents: number; unpricedOpen: number;
  soldCostCents: number; proceedsCents: number; realizedCents: number; openCount: number; soldCount: number;
};

/** Totals over all entries. Unrealized totals cover only open entries that have a price (unpricedOpen counts the rest). */
export function summarise(items: { h: HoldingInput; price: number | null }[]): PortfolioSummary {
  const s: PortfolioSummary = { openCostCents: 0, openValueCents: 0, unrealizedCents: 0, unpricedOpen: 0, soldCostCents: 0, proceedsCents: 0, realizedCents: 0, openCount: 0, soldCount: 0 };
  for (const { h, price } of items) {
    const pl = holdingPL(h, price);
    if (pl.status === "sold") { s.soldCount++; s.soldCostCents += pl.costCents; s.proceedsCents += pl.proceedsCents; s.realizedCents += pl.realizedCents; continue; }
    s.openCount++;
    if (pl.valueCents === null) { s.unpricedOpen++; continue; }
    s.openCostCents += pl.costCents; s.openValueCents += pl.valueCents; s.unrealizedCents += pl.unrealizedCents!;
  }
  return s;
}

export const pctChange = (from: number, to: number): number | null => (from > 0 ? ((to - from) / from) * 100 : null);
