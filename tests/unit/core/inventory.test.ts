import { describe, expect, it } from "vitest";
import { groupItems, parseInventoryPage, parseSeedInput, valueItems } from "@/lib/inventory";
import { parseSkinportItems, toCents, type Price } from "@/lib/prices";
import { COUNTRIES, REGIONS, REGION_SLUGS, countriesInRegion, countryName, isRegionSlug, normalizeCountry, regionOf } from "@/content/countries";
import { ESTIMATE_LABEL, INVENTORY_MESSAGES, fmtUsd, iconUrl } from "@/tools/inventory/shared";
import { getTool, LIVE_TOOLS, UNAVAILABLE_TOOLS } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { SETTING_DEFAULTS } from "@/lib/settings";
import { DEFAULT_SCHEDULES } from "@/lib/jobs/queue";
import { handlers } from "@/lib/jobs/handlers";
import { ASSETS_PAGE_1, ASSETS_PAGE_2, COMMUNITY_FULL, COMMUNITY_PAGE_1, DESCRIPTIONS, EXPECTED, OFFICIAL_BLANK, OFFICIAL_EMPTY, OFFICIAL_PAGE_1, OFFICIAL_PAGE_2, SKINPORT_ITEMS } from "../../fixtures/inventory";

function priceMap(): Map<string, Price> {
  const m = new Map<string, Price>();
  for (const r of parseSkinportItems(SKINPORT_ITEMS)) { const cents = r.suggestedUsdCents ?? r.minUsdCents; if (cents !== null) m.set(r.marketHashName, { cents, page: r.itemPage }); }
  return m;
}

describe("inventory payload parser", () => {
  it("reads the official Web API shape (wrapped in response) with pagination markers", () => {
    const p1 = parseInventoryPage(OFFICIAL_PAGE_1)!;
    expect(p1.assets).toEqual([{ classid: "1001", instanceid: "188530139", amount: 1, copy: { assetId: "11" } }, { classid: "1002", instanceid: "0", amount: 3, copy: { assetId: "12" } }]);
    expect(p1.more).toBe(true);
    expect(p1.lastAssetId).toBe("12");
    expect(p1.total).toBe(6);
    expect(p1.descriptions[0]).toMatchObject({ classid: "1001", marketHashName: "AK-47 | Redline (Field-Tested)", name: "AK-47 | Redline", type: "Rifle", marketable: true, tradable: true });
    const p2 = parseInventoryPage(OFFICIAL_PAGE_2)!;
    expect(p2.more).toBe(false);
    expect(p2.lastAssetId).toBeNull();
    expect(p2.assets).toHaveLength(ASSETS_PAGE_2.length);
  });

  it("reads the community shape (flat, more_items as 1, numeric amount, boolean marketable)", () => {
    const p = parseInventoryPage(COMMUNITY_PAGE_1)!;
    expect(p.more).toBe(true);
    expect(p.lastAssetId).toBe("12");
    const full = parseInventoryPage(COMMUNITY_FULL)!;
    expect(full.assets).toHaveLength(6);
    expect(full.assets.find((a) => a.classid === "1004")!.amount).toBe(2);
    expect(full.descriptions.find((d) => d.classid === "1005")).toMatchObject({ marketable: true, type: "Sniper Rifle" });
    expect(full.descriptions.find((d) => d.classid === "1003")).toMatchObject({ marketable: false, tradable: false, type: "Collectible" });
  });

  it("treats blank and empty answers as such and never invents items", () => {
    expect(parseInventoryPage(OFFICIAL_BLANK)).toEqual({ assets: [], descriptions: [], more: false, lastAssetId: null, total: null });
    expect(parseInventoryPage(OFFICIAL_EMPTY)!.total).toBe(0);
    expect(parseInventoryPage(null)).toBeNull();
    expect(parseInventoryPage("null")).toBeNull();
    expect(parseInventoryPage([])).toBeNull();
  });

  it("drops malformed rows and unsafe icon values", () => {
    const p = parseInventoryPage({
      assets: [{ classid: "7", instanceid: "0", amount: "-4" }, { classid: "abc" }, null, { classid: 8, amount: "2" }, { instanceid: "0" }],
      descriptions: [{ classid: "7", icon_url: "https://evil.example/x.png", name: "X", marketable: "0" }, { classid: "8", icon_url: "abc/../../etc", market_hash_name: "  ", tags: "nope" }, { name: "no class" }],
      more_items: "yes", last_assetid: "not-a-number", total_inventory_count: "many",
    })!;
    expect(p.assets).toEqual([{ classid: "7", instanceid: "0", amount: 1 }, { classid: "8", instanceid: "0", amount: 2 }]);
    expect(p.descriptions).toHaveLength(2);
    expect(p.descriptions[0]).toMatchObject({ icon: null, marketable: false, marketHashName: null, type: "Other" });
    expect(p.descriptions[1]).toMatchObject({ icon: null, marketHashName: null, name: "Unnamed item" });
    expect(p.more).toBe(false);
    expect(p.lastAssetId).toBeNull();
    expect(p.total).toBeNull();
  });
});

describe("valuation maths (integer cents)", () => {
  const pages = [parseInventoryPage(OFFICIAL_PAGE_1)!, parseInventoryPage(OFFICIAL_PAGE_2)!];
  const groups = groupItems(pages.flatMap((p) => p.assets), pages.flatMap((p) => p.descriptions));
  const v = valueItems(groups, priceMap());

  it("converts decimal prices without float drift", () => {
    expect(toCents(0.57)).toBe(57);
    expect(toCents(1.15)).toBe(115);
    expect(toCents(12.34)).toBe(1234);
    expect(toCents(null)).toBeNull();
    expect(toCents(0)).toBeNull();
    expect(toCents(-1)).toBeNull();
    expect(toCents("12.34")).toBeNull();
    expect(toCents(Number.NaN)).toBeNull();
  });

  it("groups identical items across pages and sums amounts greater than one", () => {
    const cases = groups.find((g) => g.marketHashName === "Kilowatt Case")!;
    expect(cases.count).toBe(4);
    expect(groups).toHaveLength(5);
  });

  it("sums amount × price over marketable, priced items only", () => {
    expect(v.totalUsdCents).toBe(EXPECTED.totalUsdCents);
    expect(v.totalUsdCents).toBe(5972);
    expect(v).toMatchObject(EXPECTED);
    expect(Number.isInteger(v.totalUsdCents)).toBe(true);
    expect(v.pricedCount + v.unpricedCount + v.nonMarketableCount).toBe(v.itemCount);
  });

  it("uses the minimum price when the suggested price is null", () => {
    const awp = v.items.find((i) => i.marketHashName === "AWP | Asiimov (Battle-Scarred)")!;
    expect(awp).toMatchObject({ status: "priced", priceCents: 4510, totalCents: 4510 });
  });

  it("never prices unlisted or non-marketable items", () => {
    const sticker = v.items.find((i) => i.name === "Sticker | Synthetic Test Team")!;
    expect(sticker).toMatchObject({ status: "unpriced", priceCents: null, totalCents: null, count: 2 });
    // The medal has a Skinport row in the fixture, but it is not marketable, so the row is ignored.
    const medal = v.items.find((i) => i.name === "2025 Service Medal")!;
    expect(medal).toMatchObject({ status: "not_marketable", priceCents: null, totalCents: null });
  });

  it("lists top items by line value and breaks the total down by type", () => {
    expect(v.topItems.map((t) => t.name)).toEqual(["AWP | Asiimov", "AK-47 | Redline", "Kilowatt Case"]);
    expect(v.topItems[2]).toMatchObject({ priceCents: 57, count: 4, totalCents: 228 });
    expect(v.byType.map((t) => [t.type, t.count, t.usdCents])).toEqual([["Sniper Rifle", 1, 4510], ["Rifle", 1, 1234], ["Container", 4, 228], ["Sticker", 2, 0], ["Collectible", 1, 0]]);
    expect(v.byType.reduce((n, t) => n + t.usdCents, 0)).toBe(v.totalUsdCents);
  });

  it("keeps an asset without a description but does not price it", () => {
    const g = groupItems([...parseInventoryPage({ assets: ASSETS_PAGE_1 })!.assets, { classid: "9999", instanceid: "0", amount: 1 }], parseInventoryPage({ descriptions: DESCRIPTIONS })!.descriptions);
    const r = valueItems(g, priceMap());
    expect(r.itemCount).toBe(5);
    expect(r.nonMarketableCount).toBe(1);
    expect(r.totalUsdCents).toBe(1234 + 3 * 57);
  });

  it("values an inventory with no priced items at zero priced items, not as an error and not with guesses", () => {
    const r = valueItems(groups, new Map());
    expect(r).toMatchObject({ totalUsdCents: 0, pricedCount: 0, unpricedCount: 8, nonMarketableCount: 1 });
    expect(r.topItems).toEqual([]);
  });
});

describe("Skinport price list parser", () => {
  it("keeps valid rows, converts to cents and only accepts skinport.com item pages", () => {
    const rows = parseSkinportItems(SKINPORT_ITEMS);
    expect(rows).toHaveLength(5);
    // Spec change (Skin Intelligence, daily price history): the parser now also keeps Skinport's median sale price.
    expect(rows[0]).toEqual({ marketHashName: "AK-47 | Redline (Field-Tested)", suggestedUsdCents: 1234, minUsdCents: 1190, quantity: 420, itemPage: "https://skinport.com/item/ak-47-redline-field-tested", medianUsdCents: 1350 });
    expect(rows[2]).toMatchObject({ suggestedUsdCents: null, minUsdCents: 4510 });
    expect(rows[3]).toMatchObject({ suggestedUsdCents: null, minUsdCents: null, itemPage: null, quantity: 0 });
  });
  it("returns nothing for a non-array body and de-duplicates names", () => {
    expect(parseSkinportItems({ errors: [{ message: "rate limit" }] })).toEqual([]);
    expect(parseSkinportItems([{ market_hash_name: "A", suggested_price: 1 }, { market_hash_name: "A", suggested_price: 2 }, { suggested_price: 3 }, null])).toEqual([{ marketHashName: "A", suggestedUsdCents: 200, minUsdCents: null, quantity: 0, itemPage: null }]);
  });
});

describe("country and region mapping", () => {
  it("covers every ISO-3166 alpha-2 code plus Kosovo, each in exactly one known region", () => {
    const codes = Object.keys(COUNTRIES);
    expect(codes).toHaveLength(250);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z]{2}$/);
      expect(COUNTRIES[c][0].length).toBeGreaterThan(1);
      expect(isRegionSlug(COUNTRIES[c][1])).toBe(true);
    }
    expect(REGION_SLUGS).toEqual(["europe", "north-america", "south-america", "asia", "oceania", "africa", "middle-east"]);
    expect(REGION_SLUGS.reduce((n, r) => n + countriesInRegion(r).length, 0)).toBe(250);
    for (const r of REGION_SLUGS) expect(countriesInRegion(r).length).toBeGreaterThan(0);
  });
  it("maps representative countries", () => {
    expect([regionOf("DE"), regionOf("us"), regionOf("BR"), regionOf("JP"), regionOf("AU"), regionOf("ZA"), regionOf("SA"), regionOf("MX"), regionOf("RU"), regionOf("TR"), regionOf("KZ")])
      .toEqual(["europe", "north-america", "south-america", "asia", "oceania", "africa", "middle-east", "north-america", "europe", "middle-east", "asia"]);
    expect(REGIONS["middle-east"]).toBe("Middle East");
    expect(countryName("de")).toBe("Germany");
  });
  it("never guesses a country", () => {
    for (const bad of [null, undefined, "", "ZZ", "DEU", "D", "1A", "europe"]) {
      expect(normalizeCountry(bad)).toBeNull();
      expect(regionOf(bad)).toBeNull();
      expect(countryName(bad)).toBe("Unknown");
    }
    expect(normalizeCountry(" de ")).toBe("DE");
  });
});

describe("inventory tools in the registry", () => {
  it("are live with complete content, and unavailable tools remain excluded", () => {
    for (const slug of ["cs2-inventory-value", "cs2-inventory-lookup"]) {
      const t = getTool(slug)!;
      expect(t.status).toBe("live");
      expect(LIVE_TOOLS).toContain(t);
      expect(TOOL_COMPONENTS[slug]).toBeTruthy();
      expect(t.title.length).toBeLessThanOrEqual(58);
      expect(t.description.length).toBeLessThanOrEqual(160);
      expect(t.description.length).toBeGreaterThanOrEqual(120);
      expect(t.blurb.length).toBeLessThanOrEqual(90);
      expect(t.howTo.length).toBeGreaterThanOrEqual(3);
      expect(t.sections.length).toBeGreaterThanOrEqual(3);
      expect(t.faq.length).toBeGreaterThanOrEqual(4);
      expect(t.updated).toBe("2026-12-12");
      expect(t.howTo[0]).toContain("inventory link");
      expect(JSON.stringify(t.sections)).toContain("Paste and value");
      expect(t.sources.map((s) => s.url)).toEqual(expect.arrayContaining(["https://partner.steamgames.com/doc/webapi/IEconService", "https://docs.skinport.com/"]));
      expect(t.tests).toContain("tests/unit/core/inventory.test.ts");
      for (const r of t.related) expect(getTool(r)?.status, r).toBe("live");
      expect(JSON.stringify(t)).toContain("Not Steam Market prices, not an offer to buy");
    }
    // Price comparison went live with the skin reference data; the calendar went live with the PandaScore-backed esports pages.
    expect(getTool("cs2-skin-price-comparison")?.status).toBe("live");
    expect(TOOL_COMPONENTS["cs2-skin-price-comparison"]).toBeTruthy();
    expect(getTool("cs2-tournament-calendar")?.status).toBe("live");
    for (const t of UNAVAILABLE_TOOLS) expect(LIVE_TOOLS).not.toContain(t);
  });

  it("ship switched on with a kill switch, registered schedules and handlers", () => {
    expect(SETTING_DEFAULTS["flag.inventory_lookup"]).toBe(true);
    expect(DEFAULT_SCHEDULES.find((s) => s.type === "prices.refresh")?.intervalSec).toBe(1800);
    expect(DEFAULT_SCHEDULES.find((s) => s.type === "inventory.leaderboard_refresh")?.intervalSec).toBe(3600);
    expect(DEFAULT_SCHEDULES.find((s) => s.type === "inventory.discover")?.intervalSec).toBe(900);
    for (const t of ["prices.refresh", "inventory.leaderboard_refresh", "inventory.discover"]) expect(typeof handlers[t]).toBe("function");
    // Safe crawl defaults: slow, shallow and capped.
    expect(SETTING_DEFAULTS["flag.inventory_discovery"]).toBe(true);
    expect(SETTING_DEFAULTS["inventory.crawl_max_depth"]).toBe(3);
    expect(SETTING_DEFAULTS["inventory.crawl_per_run"]).toBe(40);
    expect(SETTING_DEFAULTS["inventory.crawl_delay_ms"]).toBe(3000);
    expect(SETTING_DEFAULTS["inventory.crawl_daily_cap"]).toBe(2000);
    expect(SETTING_DEFAULTS["inventory.crawl_queue_cap"]).toBe(200000);
    expect(SETTING_DEFAULTS["inventory.min_value_cents"]).toBe(5000);
  });

  it("accepts only valid SteamID64 seeds", () => {
    expect(parseSeedInput("76561198000090001, https://steamcommunity.com/profiles/76561198000090002/\n76561198000090001 hello 123 https://evil.example/profiles/76561198000090003 99999999999999999"))
      .toEqual({ valid: ["76561198000090001", "76561198000090002"], invalid: ["hello", "123", "https://evil.example/profiles/76561198000090003", "99999999999999999"] });
    expect(parseSeedInput("")).toEqual({ valid: [], invalid: [] });
  });

  it("labels the estimate and never words an unreadable inventory as a value", () => {
    expect(ESTIMATE_LABEL).toBe("Estimate based on Skinport listing prices in USD. Not Steam Market prices, not an offer to buy.");
    expect(INVENTORY_MESSAGES.private).toBe("This inventory is private or Steam is not returning it right now.");
    for (const m of Object.values(INVENTORY_MESSAGES)) expect(m).not.toMatch(/\$0|worth nothing/);
    expect(fmtUsd(5972)).toBe("$59.72");
    expect(fmtUsd(123456789)).toBe("$1,234,567.89");
    expect(iconUrl("abc")).toBe("https://community.steamstatic.com/economy/image/abc/96fx96f");
  });
});

import { parseSteamWebApiItems } from "@/lib/inventory";

describe("steamwebapi.com inventory mapping", () => {
  it("maps items to assets and descriptions, extracting the icon id and ignoring junk", () => {
    const out = parseSteamWebApiItems([
      { classid: "7993040007", instanceid: "9236810231", count: 1, markethashname: "★ Butterfly Knife | Gamma Doppler (Factory New)", marketname: "★ Butterfly Knife | Gamma Doppler (Factory New)", image: "https://community.akamai.steamstatic.com/economy/image/i0CoZ81Ui0m-9KwlBY1L_18myuGuq1wfhW/360fx360f", marketable: true, tradable: true, tag1: "Knife", pricelatest: 1962.91 },
      { classid: "111", count: 3, markethashname: "Sticker | Example", marketname: "Sticker | Example", marketable: false, tradable: false, tag1: "Sticker" },
      { classid: "not-a-number" }, null, "x",
    ])!;
    expect(out.assets).toEqual([{ classid: "7993040007", instanceid: "9236810231", amount: 1 }, { classid: "111", instanceid: "0", amount: 3 }]);
    expect(out.descriptions[0]).toMatchObject({ marketHashName: "★ Butterfly Knife | Gamma Doppler (Factory New)", type: "Knife", icon: "i0CoZ81Ui0m-9KwlBY1L_18myuGuq1wfhW", marketable: true });
    expect(out.descriptions[1]).toMatchObject({ icon: null, marketable: false, type: "Sticker" });
  });
  it("returns null for a body that is not a list", () => {
    expect(parseSteamWebApiItems({ error: "PRIVATE" })).toBeNull();
  });
});

describe("asset inspection", () => {
  it("keeps float, stickers, custom names and inspect links on the correct copy", () => {
    const asset = (assetid: string, instanceid: string) => ({ assetid, classid: "30", instanceid });
    const desc = (instanceid: string, label: string) => ({ classid: "30", instanceid, market_hash_name: "Same skin", marketable: 1, descriptions: [{ name: "sticker_info", value: '<img title="Sticker: ' + label + '">' }] });
    const cert = "abcd1234".repeat(12);
    const p = parseInventoryPage({ assets: [asset("228", "3"), asset("229", "4")], descriptions: [desc("4", "B"), desc("3", "A")], asset_properties: [
      { assetid: "229", asset_properties: [{ propertyid: 5, string_value: "My skin" }, { propertyid: 2, float_value: 0.21 }] },
      { assetid: "228", asset_properties: [{ propertyid: 1, int_value: 0 }, { propertyid: 6, string_value: cert }] },
    ] })!;
    expect(groupItems(p.assets, p.descriptions)[0].copies).toEqual([
      { assetId: "228", pattern: 0, inspect: "steam://run/730//+csgo_econ_action_preview%20" + cert, stickers: ["A"] },
      { assetId: "229", wear: 0.21, nameTag: "My skin", stickers: ["B"] },
    ]);
  });
  it("reads a provider record with price history and a Valve catalog icon", () => {
    const img = "https://cdn.steamstatic.com/apps/730/icons/econ/test.png";
    const p = parseSteamWebApiItems([{ classid: "30", assetid: "2", markethashname: "Variant", pricelatest: 2, itemtype: "Rifle", image: img, float: { floatvalue: 0, paintseed: 5 }, nametag: "Test" }])!;
    expect(p.descriptions[0]).toMatchObject({ marketable: true, type: "Rifle", icon: img });
    expect(iconUrl(img)).toBe(img);
    expect(p.assets[0].copy).toMatchObject({ wear: 0, nameTag: "Test" });
  });
});

it("honors Steam's retry delay across different Community inventory URLs", async () => {
  const { providerFetch } = await import("@/lib/usage");
  const { vi } = await import("vitest");
  const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "120" } }));
  try {
    const options = { retries: 0, respectRetryAfter: true };
    const source = "inventory-cooldown-test";
    expect((await providerFetch(source, "https://example.test/1", {}, options)).status).toBe(429);
    await expect(providerFetch(source, "https://example.test/2", {}, options)).rejects.toMatchObject({ cause: { message: "HTTP 429" } });
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally { fetcher.mockRestore(); }
});
