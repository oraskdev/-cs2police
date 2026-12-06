// Synthetic payloads shaped like the two Steam inventory sources and the Skinport items list.
// Constructed by hand from the documented field names; no real account data.

const tag = (type: string) => [{ category: "Quality", internal_name: "normal", localized_category_name: "Category", localized_tag_name: "Normal" }, { category: "Type", internal_name: `CSGO_Type_${type}`, localized_category_name: "Type", localized_tag_name: type }];
const ICON = "-9a81dlWLwJ2UUGcVs_nsVtzdOEdtWwKGZZLQHTxDZ7I56KU0Zwwo4NUX4oFJZEHLbXH5ApeO4YmlhxYQknCRvCo04DEVlxkKgpot7HxfDhjxszJemkV09";

export const DESCRIPTIONS = [
  { appid: 730, classid: "1001", instanceid: "188530139", icon_url: `${ICON}AK`, name: "AK-47 | Redline", market_name: "AK-47 | Redline (Field-Tested)", market_hash_name: "AK-47 | Redline (Field-Tested)", type: "Classified Rifle", tradable: 1, marketable: 1, commodity: 0, tags: tag("Rifle") },
  { appid: 730, classid: "1002", instanceid: "0", icon_url: `${ICON}CASE`, name: "Kilowatt Case", market_hash_name: "Kilowatt Case", type: "Base Grade Container", tradable: 1, marketable: 1, commodity: 1, tags: tag("Container") },
  { appid: 730, classid: "1003", instanceid: "0", icon_url: `${ICON}MEDAL`, name: "2025 Service Medal", market_hash_name: "2025 Service Medal", type: "Extraordinary Collectible", tradable: 0, marketable: 0, commodity: 0, tags: tag("Collectible") },
  { appid: 730, classid: "1004", instanceid: "0", icon_url: `${ICON}STICKER`, name: "Sticker | Synthetic Test Team", market_hash_name: "Sticker | Synthetic Test Team", type: "High Grade Sticker", tradable: 1, marketable: 1, commodity: 1, tags: tag("Sticker") },
  { appid: 730, classid: "1005", instanceid: "480085569", icon_url: `${ICON}AWP`, name: "AWP | Asiimov", market_hash_name: "AWP | Asiimov (Battle-Scarred)", type: "Covert Sniper Rifle", tradable: 1, marketable: true, commodity: 0, tags: tag("Sniper Rifle") },
];

const asset = (assetid: string, classid: string, instanceid: string, amount: string | number = "1") => ({ appid: 730, contextid: "2", assetid, classid, instanceid, amount });

export const ASSETS_PAGE_1 = [asset("11", "1001", "188530139"), asset("12", "1002", "0", "3")];
export const ASSETS_PAGE_2 = [asset("21", "1002", "0"), asset("22", "1003", "0"), asset("23", "1004", "0", 2), asset("24", "1005", "480085569")];

/** Official Web API shape: payload wrapped in `response`, paginated with last_assetid / more_items. */
export const OFFICIAL_PAGE_1 = { response: { assets: ASSETS_PAGE_1, descriptions: DESCRIPTIONS.slice(0, 2), more_items: true, last_assetid: "12", total_inventory_count: 6 } };
export const OFFICIAL_PAGE_2 = { response: { assets: ASSETS_PAGE_2, descriptions: DESCRIPTIONS.slice(1), total_inventory_count: 6 } };
/** What the official API answered for private or empty inventories when it was tried. */
export const OFFICIAL_BLANK = { response: {} };
export const OFFICIAL_EMPTY = { response: { total_inventory_count: 0 } };

/** Community endpoint shape: flat, `more_items` as 1, extra bookkeeping fields. */
export const COMMUNITY_FULL = { assets: [...ASSETS_PAGE_1, ...ASSETS_PAGE_2], descriptions: DESCRIPTIONS, total_inventory_count: 6, success: 1, rwgrecaptcha_key: "synthetic" };
export const COMMUNITY_PAGE_1 = { assets: ASSETS_PAGE_1, descriptions: DESCRIPTIONS.slice(0, 2), more_items: 1, last_assetid: "12", total_inventory_count: 6, success: 1 };
export const COMMUNITY_PAGE_2 = { assets: ASSETS_PAGE_2, descriptions: DESCRIPTIONS.slice(1), total_inventory_count: 6, success: 1 };

/** Skinport /v1/items rows. The AWP has no suggested price (min price is used); the sticker is not listed at all. */
export const SKINPORT_ITEMS = [
  { market_hash_name: "AK-47 | Redline (Field-Tested)", currency: "USD", suggested_price: 12.34, item_page: "https://skinport.com/item/ak-47-redline-field-tested", market_page: "https://skinport.com/market?item=Redline", min_price: 11.9, max_price: 40, mean_price: 14.2, median_price: 13.5, quantity: 420, created_at: 1535988253, updated_at: 1765000000 },
  { market_hash_name: "Kilowatt Case", currency: "USD", suggested_price: 0.57, item_page: "https://skinport.com/item/kilowatt-case", min_price: 0.52, max_price: 2, mean_price: 0.6, median_price: 0.58, quantity: 9000, updated_at: 1765000000 },
  { market_hash_name: "AWP | Asiimov (Battle-Scarred)", currency: "USD", suggested_price: null, item_page: "https://skinport.com/item/awp-asiimov-battle-scarred", min_price: 45.1, max_price: 80, mean_price: 50, median_price: 49, quantity: 12, updated_at: 1765000000 },
  { market_hash_name: "Synthetic Unlisted Item", currency: "USD", suggested_price: null, item_page: "https://evil.example/not-skinport", min_price: null, max_price: null, mean_price: null, median_price: null, quantity: 0, updated_at: 1765000000 },
  { market_hash_name: "2025 Service Medal", currency: "USD", suggested_price: 999.99, item_page: null, min_price: 999.99, quantity: 1, updated_at: 1765000000 },
];

export const PRICE_NAMES = SKINPORT_ITEMS.map((i) => i.market_hash_name);

/** AK 1 × 1234 + case 4 × 57 + AWP 1 × 4510 (min price). The medal has a price row but is not marketable; the sticker has no price. */
export const EXPECTED = { totalUsdCents: 1234 + 4 * 57 + 4510, itemCount: 9, pricedCount: 6, unpricedCount: 2, nonMarketableCount: 1 };
