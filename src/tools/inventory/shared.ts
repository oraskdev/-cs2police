/** Types and helpers shared by the server logic (src/lib/inventory.ts) and the browser components. No server imports. */

export type ItemStatus = "priced" | "unpriced" | "not_marketable";

export type AssetDetails = {
  assetId?: string;
  wear?: number;
  pattern?: number;
  finish?: number;
  nameTag?: string;
  inspect?: string;
  stickers?: string[];
  charms?: string[];
};

export type InventoryItem = {
  copies?: AssetDetails[];

  name: string;
  marketHashName: string | null;
  type: string;
  /** Steam economy icon id or a validated Valve catalog image. */
  icon: string | null;
  count: number;
  marketable: boolean;
  /** Unit price in USD cents; null when there is no price. Never guessed. */
  priceCents: number | null;
  totalCents: number | null;
  status: ItemStatus;
  /** Skinport item page, when Skinport lists the item. */
  page: string | null;
};

export type TopItem = { name: string; icon: string | null; priceCents: number; count: number; totalCents: number };
export type TypeBreakdown = { type: string; count: number; usdCents: number };

export type InventoryOk = {
  ok: true;
  steamId: string;
  totalUsdCents: number;
  itemCount: number;
  pricedCount: number;
  unpricedCount: number;
  nonMarketableCount: number;
  topItems: TopItem[];
  byType: TypeBreakdown[];
  items: InventoryItem[];
  /** True when Steam had more pages than we read; the total then covers only the items read. */
  truncated: boolean;
  fetchedAt: string;
  /** "import": JSON pasted by the user from their own public inventory page, not fetched by us. */
  source: "steam_api" | "community" | "steamwebapi" | "import";
  priceAsOf: string;
  /** The price list was more than 6 hours old when this inventory was valued. */
  pricesStale: boolean;
  fromCache: boolean;
  /** Source was unavailable. Items are from fetchedAt, even when repriced. */
  refreshFailed?: boolean;
};

export type InventoryErrorState = "private" | "steam_error" | "empty" | "no_prices";
export type InventoryErr = { ok: false; steamId: string; state: InventoryErrorState; message: string; /** Steam answered 429 (server-side jobs use this to back off). */ rateLimited?: boolean };
export type InventoryResult = InventoryOk | InventoryErr;

export const INVENTORY_MESSAGES: Record<InventoryErrorState, string> = {
  private: "This inventory is private or Steam is not returning it right now.",
  steam_error: "CS2Police could not read this inventory from Steam. You can value the public Steam inventory using the browser import.",
  empty: "Steam returned no CS2 items for this account.",
  no_prices: "Price data has not been loaded yet, so no value can be shown. Please try again later.",
};

export const ESTIMATE_LABEL = "Estimate based on Skinport listing prices in USD. Not Steam Market prices, not an offer to buy.";

const ICON_HOST = "https://community.steamstatic.com/economy/image/";

/** Steam CDN icon URL for a validated icon id. */
export function iconUrl(icon: string, large = false): string {
  if (isCatalogIcon(icon)) return icon;
  return `${ICON_HOST}${icon}/${large ? "512fx384f" : "96fx96f"}`;
}

export function fmtUsd(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Restrict external-app links to Valve's two documented CS2 preview forms. */
export function validInspect(value: unknown): value is string {
  return typeof value === "string" && value.length < 8192 &&
    /^steam:\/\/(?:run\/730\/\/|rungame\/730\/76561202255233023\/)\+csgo_econ_action_preview(?:%20| )(?:[a-f0-9]{16,}|[sm]\d{1,24}a\d{1,24}d\d{1,24})$/i.test(value);
}

export function isCatalogIcon(value: unknown): value is string {
  return typeof value === "string" && value.length < 750 &&
    /^https:\/\/(?:cdn\.steamstatic\.com|cdn\.akamai\.steamstatic\.com|steamcdn-a\.akamaihd\.net)\/apps\/730\/icons\/[a-zA-Z0-9_/-]+\.(?:png|webp)$/i.test(value);
}
