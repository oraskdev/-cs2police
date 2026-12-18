import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { holdingPL, pctChange, steamFeesFromBuyerPrice, steamFeesFromReceived, summarise } from "@/lib/skins/fees";
import { decide, evaluate, ALERT_COOLDOWN_MS } from "@/lib/skins/alerts";
import { INDEX_STICKER_DETAILS, baseOf, catalogRows, isIndexable, pageExists, skinVariants, slugify } from "@/lib/skins/catalog";
import { parseImport, IMPORT_MAX_BYTES } from "@/lib/inventory";
import { buildSkinDataset, validateSkinDataset } from "@/tools/research/bymykel";
import type { SkinDataset, StickerDataset } from "@/tools/research/shared";
import { BYMYKEL } from "@/tools/research/versions";
import { COMMUNITY_FULL, COMMUNITY_PAGE_1, COMMUNITY_PAGE_2 } from "../../fixtures/inventory";

describe("Steam Market fees (5% Steam + 10% CS2, each at least $0.01, rounded down)", () => {
  it("adds both fees on top of what the seller receives", () => {
    expect(steamFeesFromReceived(100)).toEqual({ sellerReceives: 100, steamFee: 5, gameFee: 10, buyerPays: 115 });
    expect(steamFeesFromReceived(1)).toEqual({ sellerReceives: 1, steamFee: 1, gameFee: 1, buyerPays: 3 });
    expect(steamFeesFromReceived(1999)).toEqual({ sellerReceives: 1999, steamFee: 99, gameFee: 199, buyerPays: 2297 });
  });
  it("inverts a buyer price to the largest amount the seller can receive", () => {
    expect(steamFeesFromBuyerPrice(115)).toMatchObject({ sellerReceives: 100, buyerPays: 115 });
    expect(steamFeesFromBuyerPrice(1000)).toMatchObject({ sellerReceives: 870, steamFee: 43, gameFee: 87, buyerPays: 1000 });
    expect(steamFeesFromBuyerPrice(3)).toMatchObject({ sellerReceives: 1, buyerPays: 3 });
    expect(steamFeesFromBuyerPrice(2)).toBeNull();
    // Round trip: for every buyer price the result never exceeds it, and one cent more received would.
    for (let b = 3; b < 3000; b += 7) {
      const r = steamFeesFromBuyerPrice(b)!;
      expect(r.buyerPays).toBeLessThanOrEqual(b);
      expect(steamFeesFromReceived(r.sellerReceives + 1).buyerPays).toBeGreaterThan(b);
    }
  });
});

describe("portfolio profit and loss", () => {
  const open = { quantity: 3, unitCostUsdCents: 1000, soldAt: null, saleUnitUsdCents: null, saleFeesUsdCents: null };
  const sold = { quantity: 2, unitCostUsdCents: 500, soldAt: "2026-12-01", saleUnitUsdCents: 900, saleFeesUsdCents: 150 };
  it("computes unrealized P/L from the reference price, and nothing without a price", () => {
    expect(holdingPL(open, 1250)).toEqual({ status: "open", costCents: 3000, valueCents: 3750, unrealizedCents: 750 });
    expect(holdingPL(open, 800)).toMatchObject({ unrealizedCents: -600 });
    expect(holdingPL(open, null)).toEqual({ status: "open", costCents: 3000, valueCents: null, unrealizedCents: null });
  });
  it("computes realized P/L from the sale price minus fees, ignoring the current price", () => {
    expect(holdingPL(sold, 99999)).toEqual({ status: "sold", costCents: 1000, proceedsCents: 1650, realizedCents: 650 });
  });
  it("summarises totals and counts unpriced open entries separately", () => {
    const s = summarise([{ h: open, price: 1250 }, { h: open, price: null }, { h: sold, price: null }]);
    expect(s).toMatchObject({ openCount: 2, unpricedOpen: 1, openCostCents: 3000, openValueCents: 3750, unrealizedCents: 750, soldCount: 1, realizedCents: 650, proceedsCents: 1650 });
  });
  it("percentage change", () => {
    expect(pctChange(1000, 1100)).toBeCloseTo(10);
    expect(pctChange(0, 5)).toBeNull();
  });
});

describe("price alert rules", () => {
  const base = { thresholdUsdCents: 1000, pct: null, direction: null, window: null };
  it("evaluates thresholds, wishlist targets and percentage moves", () => {
    expect(evaluate({ ...base, kind: "below" }, 999, null).condition).toBe(true);
    expect(evaluate({ ...base, kind: "below" }, 1001, null).condition).toBe(false);
    expect(evaluate({ ...base, kind: "above" }, 1000, null).condition).toBe(true);
    expect(evaluate({ ...base, kind: "wishlist" }, 950, null).condition).toBe(true);
    expect(evaluate({ ...base, kind: "below" }, null, null).condition).toBeNull();
    const ch = { kind: "change", thresholdUsdCents: null, pct: 10, window: "24h" };
    expect(evaluate({ ...ch, direction: "up" }, 1100, 1000).condition).toBe(true);
    expect(evaluate({ ...ch, direction: "up" }, 900, 1000).condition).toBe(false);
    expect(evaluate({ ...ch, direction: "down" }, 900, 1000).condition).toBe(true);
    expect(evaluate({ ...ch, direction: "any" }, 905, 1000).condition).toBe(false);
    expect(evaluate({ ...ch, direction: "any" }, 1100, null).condition).toBeNull();
  });
  it("fires once per crossing and respects the cooldown", () => {
    const now = Date.now();
    expect(decide({ armed: true, lastFiredAt: null }, true, now)).toEqual({ fire: true, armed: false });
    expect(decide({ armed: false, lastFiredAt: new Date(now - 1000) }, true, now)).toEqual({ fire: false, armed: false });
    expect(decide({ armed: false, lastFiredAt: new Date(now - 1000) }, false, now)).toEqual({ fire: false, armed: true });
    // Re-armed but crossed again within the cooldown: waits.
    expect(decide({ armed: true, lastFiredAt: new Date(now - 1000) }, true, now)).toEqual({ fire: false, armed: true });
    expect(decide({ armed: true, lastFiredAt: new Date(now - ALERT_COOLDOWN_MS) }, true, now)).toEqual({ fire: true, armed: false });
    // Unknown price: state unchanged.
    expect(decide({ armed: false, lastFiredAt: null }, null, now)).toEqual({ fire: false, armed: false });
  });
});

describe("catalogue helpers", () => {
  it("slugs and market-name bases", () => {
    expect(slugify("★ Karambit | Doppler")).toBe("karambit-doppler");
    expect(slugify("AK-47 | Redline")).toBe("ak-47-redline");
    expect(slugify("Kawaii Killer (Holo) | Katowice 2014")).toBe("kawaii-killer-holo-katowice-2014");
    expect(baseOf("★ StatTrak™ Karambit | Doppler (Factory New)")).toBe("★ Karambit | Doppler");
    expect(baseOf("StatTrak™ AK-47 | Redline (Field-Tested)")).toBe("AK-47 | Redline");
    expect(baseOf("Souvenir AWP | Dragon Lore (Factory New)")).toBe("AWP | Dragon Lore");
    expect(baseOf("Sticker | Crown (Foil)")).toBe("Sticker | Crown (Foil)");
  });
  it("lists every tradable variant of a skin", () => {
    const v = skinVariants({ marketBase: "★ Karambit | Doppler", wears: ["Factory New", "Minimal Wear"], stattrak: true, souvenir: false }).map((x) => x.name);
    expect(v).toEqual(["★ Karambit | Doppler (Factory New)", "★ Karambit | Doppler (Minimal Wear)", "★ StatTrak™ Karambit | Doppler (Factory New)", "★ StatTrak™ Karambit | Doppler (Minimal Wear)"]);
    expect(skinVariants({ marketBase: "★ Karambit", wears: [], stattrak: true, souvenir: false }).map((x) => x.name)).toEqual(["★ Karambit", "★ StatTrak™ Karambit"]);
    expect(skinVariants({ marketBase: "AWP | Dragon Lore", wears: ["Factory New"], stattrak: false, souvenir: true }).map((x) => x.name)).toEqual(["AWP | Dragon Lore (Factory New)", "Souvenir AWP | Dragon Lore (Factory New)"]);
  });
  it("indexes only pages with useful content", () => {
    const skin = { kind: "skin", image: "https://community.akamai.steamstatic.com/economy/image/x", collections: ["The Dust Collection"], crates: [], minFloat: 0, maxFloat: 0.8 };
    expect(isIndexable(skin, false)).toBe(true); // image + collection + float range
    expect(isIndexable({ ...skin, collections: [] }, false)).toBe(false); // thin: no source, no price
    expect(isIndexable({ ...skin, collections: [] }, true)).toBe(true);
    expect(isIndexable({ ...skin, image: null }, true)).toBe(false);
    const sticker = { kind: "sticker", image: "https://cdn.steamstatic.com/apps/730/icons/x.png", collections: [], crates: ["Capsule"], minFloat: null, maxFloat: null };
    expect(isIndexable(sticker, false)).toBe(false); // a sticker without a price is noindex
    // Sticker detail pages are noindex for now (thin-page cleanup, see INDEX_STICKER_DETAILS), even with a price.
    expect(isIndexable(sticker, true)).toBe(INDEX_STICKER_DETAILS);
    expect(INDEX_STICKER_DETAILS).toBe(false);
    expect(pageExists({ ...sticker, image: null }, false)).toBe(false); // nothing to show: 404
  });
  it("the vendored skin snapshot matches its pinned version and validates", () => {
    const d = JSON.parse(gunzipSync(readFileSync(path.resolve(process.cwd(), "src/tools/research/data/skins.json.gz"))).toString("utf8")) as SkinDataset;
    expect(d.source.commit).toBe(BYMYKEL.commit);
    expect(d.rows.length).toBe(BYMYKEL.skins);
    validateSkinDataset(d);
    const k = d.rows.find((r) => r.n === "★ Karambit | Doppler")!;
    expect(k.ph.sort()).toEqual(["Black Pearl", "Phase 1", "Phase 2", "Phase 3", "Phase 4", "Ruby", "Sapphire"]);
  });
  it("builds unique slugs and keeps stickers in their own namespace", () => {
    const skins = buildSkinDataset([
      { name: "AK-47 | Redline", weapon: { id: "ak47", name: "AK-47" }, category: { name: "Rifles" }, pattern: { id: "x", name: "Redline" }, paint_index: "282", rarity: { name: "Classified", color: "#d32ce6" }, min_float: 0.1, max_float: 0.7, stattrak: true, wears: [{ name: "Field-Tested" }], collections: [], crates: [{ name: "Phoenix Case" }], image: "https://community.akamai.steamstatic.com/economy/image/abc" },
      { name: "AK 47 | Redline", weapon: { id: "ak47", name: "AK-47" }, paint_index: "283", rarity: { name: "Classified", color: "#d32ce6" }, image: null },
    ], { commit: "0".repeat(40), fetchedAt: "2026-12-09" });
    const stickers: StickerDataset = { v: 1, source: { repo: "x", commit: "0".repeat(40), fetchedAt: "2026-12-09", file: "x" }, rarities: [{ name: "High Grade", color: "#4b69ff" }], types: ["Event"], tournaments: ["Katowice 2014"], effects: ["Holo"], sources: ["Capsule"], rows: [[1, "AK-47 | Redline", 0, 0, 0, 0, 0, "c:x.png"]] };
    const rows = catalogRows(skins, stickers, "v");
    expect(rows.map((r) => r.slug)).toEqual(["ak-47-redline", "ak-47-redline-283", "sticker:ak-47-redline"]);
    expect(rows[0]).toMatchObject({ wears: ["Field-Tested"], crates: ["Phoenix Case"], minFloat: 0.1, maxFloat: 0.7, stattrak: true });
    expect(rows[2]).toMatchObject({ kind: "sticker", marketBase: "Sticker | AK-47 | Redline", tournament: "Katowice 2014", image: "https://cdn.steamstatic.com/apps/730/icons/x.png" });
  });
});

describe("manual inventory import parsing", () => {
  it("parses a pasted community inventory page with the shared parser", () => {
    const r = parseImport(JSON.stringify(COMMUNITY_FULL));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.assets).toHaveLength(6); expect(r.ownerSteamId).toBeNull(); expect(r.more).toBe(false); }
  });
  it("accepts several pages as an array and reports the owner SteamID when present", () => {
    const r = parseImport(JSON.stringify([{ ...COMMUNITY_PAGE_1, steamid: "76561198000012345" }, COMMUNITY_PAGE_2]));
    expect(r.ok && r.assets.length === 6 && r.ownerSteamId === "76561198000012345").toBe(true);
  });
  it("rejects junk, failures, conflicting owners, too many pages and oversize input", () => {
    expect(parseImport("not json")).toMatchObject({ ok: false });
    expect(parseImport("null")).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify({ success: false }))).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify({ assets: [], descriptions: [], total_inventory_count: 0, success: 1 }))).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify([{ ...COMMUNITY_PAGE_1, steamid: "76561198000012345" }, { ...COMMUNITY_PAGE_2, steamid: "76561198000099999" }]))).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify(Array(6).fill(COMMUNITY_PAGE_1)))).toMatchObject({ ok: false });
    expect(parseImport(" ".repeat(IMPORT_MAX_BYTES + 1))).toMatchObject({ ok: false, error: expect.stringContaining("too large") });
  });
});
