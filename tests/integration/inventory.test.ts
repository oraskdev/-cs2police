import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.77" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

// Never a real key: every outbound call in this file is answered by the fetch stub below.
process.env.STEAM_API_KEY = "TEST-KEY-NOT-REAL";

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { invalidateSettings, setSetting, type SettingKey } from "@/lib/settings";
import { breakerReport, resetProviderBreaker } from "@/lib/usage";
import { HttpError } from "@/lib/session";
import { priceStatus, pricesFor, refreshPrices, upsertPrices } from "@/lib/prices";
import {
  fallbackEstimate, REMOVAL_SUBJECT_PREFIX, addSeeds, applyListing, boardIndex, discoverInventories, enqueueSeed, excludeAccount, getBoard, indexableBoardPaths, inventoryAdminStats, leaderboardStatus,
  loadCrawlState, recordLookup, refreshLeaderboard, removeSelf, requestRemoval, resolveBoard, restoreSelf, setEntryHidden, unexcludeAccount, valueInventory, type AdminActor,
} from "@/lib/inventory";
import { deleteAccount } from "@/lib/account";
import { sitemapUrls } from "@/lib/sitemap";
import type { SteamSummary } from "@/lib/steam/api";
import { ASSETS_PAGE_1, COMMUNITY_FULL, DESCRIPTIONS, EXPECTED, OFFICIAL_BLANK, OFFICIAL_EMPTY, OFFICIAL_PAGE_1, OFFICIAL_PAGE_2, PRICE_NAMES, SKINPORT_ITEMS } from "../fixtures/inventory";

// Synthetic SteamIDs only.
const PREFIX = "7656119800009";
const sid = (n: number) => `${PREFIX}${String(n).padStart(4, "0")}`;

type InvKind = "public" | "small" | "private" | "empty" | "429" | "500";
const world = {
  skinport: SKINPORT_ITEMS as unknown,
  inv: new Map<string, InvKind>(),
  community: new Map<string, "full" | "429">(),
  profiles: new Map<string, { vis: number; country?: string }>(),
  friends: new Map<string, string[] | "429">(),
};
let calls: { url: string; headers: Record<string, string> }[] = [];
const count = (needle: string) => calls.filter((c) => c.url.includes(needle)).length;
const J = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

function respond(u: URL): Response {
  const q = u.searchParams;
  if (u.hostname === "api.skinport.com") return world.skinport === "429" ? new Response("", { status: 429 }) : J(world.skinport);
  if (u.hostname === "steamcommunity.com") {
    const id = u.pathname.split("/")[2];
    const k = world.community.get(id);
    return k === "full" ? J(COMMUNITY_FULL) : k === "429" ? new Response("", { status: 429 }) : new Response("null", { status: 403 });
  }
  if (u.hostname !== "api.steampowered.com") throw new Error(`unexpected outbound host ${u.hostname}`);
  if (q.get("key") !== "TEST-KEY-NOT-REAL") return new Response("", { status: 403 });
  if (u.pathname.includes("GetPlayerSummaries")) {
    return J({ response: { players: (q.get("steamids") ?? "").split(",").map((id) => { const p = world.profiles.get(id) ?? { vis: 3 }; return { steamid: id, personaname: `inv-test-${id.slice(-4)}`, profileurl: `https://steamcommunity.com/profiles/${id}/`, avatarfull: "https://avatars.steamstatic.com/synthetic_full.jpg", communityvisibilitystate: p.vis, ...(p.country ? { loccountrycode: p.country } : {}) }; }) } });
  }
  if (u.pathname.includes("GetPlayerBans")) return J({ players: (q.get("steamids") ?? "").split(",").map((id) => ({ SteamId: id, CommunityBanned: false, VACBanned: false, NumberOfVACBans: 0, DaysSinceLastBan: 0, NumberOfGameBans: 0, EconomyBan: "none" })) });
  if (u.pathname.includes("GetFriendList")) {
    const f = world.friends.get(q.get("steamid") ?? "");
    return f === undefined ? new Response("", { status: 401 }) : f === "429" ? new Response("", { status: 429 }) : J({ friendslist: { friends: f.map((steamid) => ({ steamid, relationship: "friend", friend_since: 1700000000 })) } });
  }
  if (u.pathname.includes("GetInventoryItemsWithDescriptions")) {
    const k = world.inv.get(q.get("steamid") ?? "") ?? "private";
    if (k === "429" || k === "500") return new Response("", { status: Number(k) });
    if (k === "private") return J(OFFICIAL_BLANK);
    if (k === "empty") return J(OFFICIAL_EMPTY);
    if (k === "small") return J({ response: { assets: [ASSETS_PAGE_1[0]], descriptions: [DESCRIPTIONS[0]], total_inventory_count: 1 } });
    return J(q.get("start_assetid") === "12" ? OFFICIAL_PAGE_2 : OFFICIAL_PAGE_1);
  }
  throw new Error(`unexpected Steam path ${u.pathname}`);
}

const SETTINGS_TOUCHED: SettingKey[] = ["flag.inventory_lookup", "inventory.min_value_cents", "inventory.crawl_max_depth", "inventory.crawl_per_run", "inventory.crawl_daily_cap", "inventory.crawl_queue_cap"];

async function resetState() {
  await db.setting.deleteMany({ where: { key: { in: [...SETTINGS_TOUCHED, "inventory.crawl.state"] } } });
  invalidateSettings();
  await db.inventoryLeaderboardEntry.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventorySnapshot.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventoryCrawlQueue.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventoryExclusion.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.ticket.deleteMany({ where: { subject: { startsWith: `${REMOVAL_SUBJECT_PREFIX}${PREFIX}` } } });
  await db.steamProfileCache.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  world.inv.clear(); world.community.clear(); world.profiles.clear(); world.friends.clear(); world.skinport = SKINPORT_ITEMS;
  for (const p of ["steam", "steam_inventory", "steam_community", "steam_friends", "skinport"]) resetProviderBreaker(p);
  calls = [];
}

async function cleanupAll() {
  await resetState();
  await db.itemPrice.deleteMany({ where: { marketHashName: { in: [...PRICE_NAMES, "Synthetic Extra Item"] } } });
  await db.setting.deleteMany({ where: { key: "prices.skinport.last" } });
  await db.rateLimit.deleteMany({ where: { OR: [{ key: { startsWith: "inventory:" } }, { key: { startsWith: "inv-removal:" } }] } });
  const users = await db.user.findMany({ where: { OR: [{ steamId: { startsWith: PREFIX } }, { personaName: { startsWith: "inv-test-" } }] }, select: { id: true } });
  if (users.length) await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
}

const audit: { action: string; reason?: string }[] = [];
const actor: AdminActor = { id: "inv-test-admin", role: "ADMIN", log: async (a) => { audit.push({ action: a.action, reason: a.reason }); } };
const summary = (id: string, over: Partial<SteamSummary> = {}): SteamSummary => ({ steamId: id, personaName: `inv-test-${id.slice(-4)}`, profileUrl: `https://steamcommunity.com/profiles/${id}`, avatar: "https://avatars.steamstatic.com/synthetic_full.jpg", visibility: 3, timeCreated: null, countryCode: null, ...over });
const status = async (p: Promise<unknown>) => { try { await p; return 200; } catch (e) { return e instanceof HttpError ? e.status : 500; } };
const mkEntry = (n: number, country: string | null, cents: number, extra: Record<string, unknown> = {}) =>
  db.inventoryLeaderboardEntry.create({ data: { steamId: sid(n), personaName: `inv-test-${n}`, country, totalUsdCents: cents, itemCount: 10, checkedAt: new Date(), ...extra } });

beforeAll(async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    calls.push({ url: u.href, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return respond(u);
  });
  await cleanupAll();
  await refreshPrices({ minItems: 1 });
});
beforeEach(resetState);
afterAll(async () => { await cleanupAll(); vi.unstubAllGlobals(); });

describe("Skinport price refresh", () => {
  it("fetches once with brotli accepted and upserts every row", async () => {
    calls = [];
    const r = await refreshPrices({ minItems: 1 });
    expect(r.items).toBe(5);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.skinport.com/v1/items?app_id=730&currency=USD");
    expect(calls[0].headers["accept-encoding"]).toBe("br");
    const ak = await db.itemPrice.findUnique({ where: { marketHashName: "AK-47 | Redline (Field-Tested)" } });
    expect(ak).toMatchObject({ suggestedUsdCents: 1234, minUsdCents: 1190, quantity: 420, itemPage: "https://skinport.com/item/ak-47-redline-field-tested" });
    const ps = await priceStatus();
    expect(ps.stale).toBe(false);
    expect(ps.items).toBe(5);
  });

  it("updates existing rows in place (ON CONFLICT) and applies the suggested → min fallback", async () => {
    const before = await db.itemPrice.count();
    await upsertPrices([{ marketHashName: "AK-47 | Redline (Field-Tested)", suggestedUsdCents: 1300, minUsdCents: 1200, quantity: 1, itemPage: null }, { marketHashName: "Synthetic Extra Item", suggestedUsdCents: null, minUsdCents: null, quantity: 0, itemPage: null }]);
    expect(await db.itemPrice.count()).toBe(before + 1);
    const m = await pricesFor(["AK-47 | Redline (Field-Tested)", "AWP | Asiimov (Battle-Scarred)", "Synthetic Extra Item", "Not In The List"]);
    expect(m.get("AK-47 | Redline (Field-Tested)")?.cents).toBe(1300);
    expect(m.get("AWP | Asiimov (Battle-Scarred)")?.cents).toBe(4510);
    expect(m.has("Synthetic Extra Item")).toBe(false);
    expect(m.has("Not In The List")).toBe(false);
    await refreshPrices({ minItems: 1 });
    expect((await pricesFor(["AK-47 | Redline (Field-Tested)"])).get("AK-47 | Redline (Field-Tested)")?.cents).toBe(1234);
  });

  it("rejects a short or failed answer and leaves the freshness date alone", async () => {
    const before = (await priceStatus()).asOf!.toISOString();
    await expect(refreshPrices()).rejects.toThrow(/only 5 items/);
    world.skinport = "429";
    await expect(refreshPrices({ minItems: 1 })).rejects.toThrow();
    world.skinport = { errors: [{ message: "rate limited" }] };
    await expect(refreshPrices({ minItems: 1 })).rejects.toThrow(/only 0 items/);
    expect((await priceStatus()).asOf!.toISOString()).toBe(before);
    expect((await priceStatus(Date.now() + 7 * 3600_000)).stale).toBe(true);
  });
});

describe("valueInventory", () => {
  it("reads every page from the official API, values in cents and caches for 6 hours", async () => {
    world.inv.set(sid(1), "public");
    const r = await valueInventory(sid(1), { pageDelayMs: 0 });
    expect(r).toMatchObject({ ok: true, source: "steam_api", fromCache: false, pricesStale: false, truncated: false, ...EXPECTED });
    const inv = calls.filter((c) => c.url.includes("GetInventoryItemsWithDescriptions"));
    expect(inv).toHaveLength(2);
    expect(inv[0].url).toContain("appid=730");
    expect(inv[0].url).toContain("contextid=2");
    expect(inv[0].url).not.toContain("start_assetid");
    expect(inv[1].url).toContain("start_assetid=12");
    expect(count("steamcommunity.com")).toBe(0);
    calls = [];
    const again = await valueInventory(sid(1));
    expect(again).toMatchObject({ ok: true, fromCache: true, totalUsdCents: EXPECTED.totalUsdCents });
    expect(calls).toHaveLength(0);
    const snap = await db.inventorySnapshot.findUnique({ where: { steamId: sid(1) } });
    expect(snap).toMatchObject({ totalUsdCents: 5972, itemCount: 9, pricedCount: 6, unpricedCount: 2, nonMarketableCount: 1, source: "steam_api" });
    expect((snap!.topItems as unknown[]).length).toBe(3);
  });

  it("reprices stored items during downtime without claiming a live read or listing it", async () => {
    const id=sid(97);
    world.inv.set(id,"public");
    await valueInventory(id,{pageDelayMs:0});
    const snapshot=await db.inventorySnapshot.findUniqueOrThrow({where:{steamId:id}});
    const old={...snapshot,priceAsOf:new Date(0),fetchedAt:new Date(10000),totalUsdCents:1};
    const newer=new Date();
    const next=await fallbackEstimate(old,newer);
    expect(next).toMatchObject({refreshFailed:true,fromCache:true,totalUsdCents:snapshot.totalUsdCents,priceAsOf:newer.toISOString(),fetchedAt:old.fetchedAt.toISOString()});
    expect(await applyListing(id,summary(id),next)).toBe("unknown");
    expect(await fallbackEstimate({...old,items:[]},newer)).toMatchObject({totalUsdCents:1,priceAsOf:old.priceAsOf.toISOString()});
    expect(await db.inventorySnapshot.findUnique({where:{steamId:id}})).toEqual(snapshot);
  });

  it("falls back to the community endpoint when the official API returns nothing", async () => {
    world.community.set(sid(2), "full");
    const r = await valueInventory(sid(2), { pageDelayMs: 0 });
    expect(r).toMatchObject({ ok: true, source: "community", ...EXPECTED });
    expect(count("GetInventoryItemsWithDescriptions")).toBe(1);
    expect(count(`steamcommunity.com/inventory/${sid(2)}/730/2`)).toBe(1);
  });

  it("reports private / not returned as an error state, never as a value of zero", async () => {
    const r = await valueInventory(sid(3));
    expect(r).toEqual({ ok: false, steamId: sid(3), state: "private", message: "This inventory is private or Steam is not returning it right now." });
    expect("totalUsdCents" in r).toBe(false);
    expect(await db.inventorySnapshot.findUnique({ where: { steamId: sid(3) } })).toBeNull();
  });

  it("distinguishes an explicitly empty inventory and Steam errors", async () => {
    world.inv.set(sid(4), "empty");
    expect(await valueInventory(sid(4))).toMatchObject({ ok: false, state: "empty" });
    world.inv.set(sid(5), "500"); world.community.set(sid(5), "429");
    expect(await valueInventory(sid(5))).toMatchObject({ ok: false, state: "steam_error" });
    expect(await db.inventorySnapshot.count({ where: { steamId: { in: [sid(4), sid(5)] } } })).toBe(0);
  });

  it("drops a cached valuation once the inventory is private, and refuses invalid ids", async () => {
    world.inv.set(sid(6), "public");
    expect((await valueInventory(sid(6), { pageDelayMs: 0 })).ok).toBe(true);
    world.inv.set(sid(6), "private");
    expect(await valueInventory(sid(6), { fresh: true })).toMatchObject({ ok: false, state: "private" });
    expect(await db.inventorySnapshot.findUnique({ where: { steamId: sid(6) } })).toBeNull();
    await expect(valueInventory("not-an-id")).rejects.toThrow();
  });
});

describe("leaderboard listing rules", () => {
  it("lists a public account at or above the minimum, with country from the Steam profile", async () => {
    world.inv.set(sid(10), "public");
    const inv = await valueInventory(sid(10), { pageDelayMs: 0 });
    expect(await recordLookup(sid(10), summary(sid(10), { countryCode: "DE" }), inv)).toBe("listed");
    const e = await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(10) } });
    expect(e).toMatchObject({ country: "DE", totalUsdCents: 5972, itemCount: 9, hiddenAt: null, userId: null });
    expect((await db.inventoryCrawlQueue.findUnique({ where: { steamId: sid(10) } }))?.depth).toBe(0);
  });

  it("does not list below the minimum, private profiles, unreadable inventories or unknown profiles", async () => {
    world.inv.set(sid(11), "small");
    const small = await valueInventory(sid(11));
    expect(small).toMatchObject({ ok: true, totalUsdCents: 1234 });
    expect(await recordLookup(sid(11), summary(sid(11)), small)).toBe("below_minimum");
    world.inv.set(sid(12), "public");
    const ok = await valueInventory(sid(12), { pageDelayMs: 0 });
    expect(await recordLookup(sid(12), summary(sid(12), { visibility: 1 }), ok)).toBe("not_public");
    expect(await recordLookup(sid(12), null, ok)).toBe("unknown");
    expect(await recordLookup(sid(13), summary(sid(13)), await valueInventory(sid(13)))).toBe("not_public");
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: { in: [sid(11), sid(12), sid(13)] } } })).toBe(0);
    // The threshold is configurable.
    await setSetting("inventory.min_value_cents", 1000);
    expect(await recordLookup(sid(11), summary(sid(11)), small)).toBe("listed");
    await setSetting("inventory.min_value_cents", 5973);
    expect(await applyListing(sid(11), summary(sid(11)), small)).toBe("below_minimum");
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(11) } })).toBeNull();
  });

  it("drops a listed account as soon as a lookup finds it private", async () => {
    await mkEntry(14, "FR", 90000);
    expect(await recordLookup(sid(14), summary(sid(14)), await valueInventory(sid(14)))).toBe("not_public");
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(14) } })).toBeNull();
  });

  it("orders by value and filters by country and region; unknown country is global only", async () => {
    await mkEntry(20, "DE", 500000); await mkEntry(21, "FR", 900000); await mkEntry(22, "US", 700000); await mkEntry(23, null, 800000); await mkEntry(24, "DE", 600000);
    await mkEntry(25, "DE", 99999999, { hiddenAt: new Date(), hiddenReason: "staff test" });
    const global = await getBoard({ kind: "global" });
    expect(global.total).toBe(5);
    expect(global.rows.map((r) => [r.rank, r.steamId, r.totalUsdCents])).toEqual([[1, sid(21), 900000], [2, sid(23), 800000], [3, sid(22), 700000], [4, sid(24), 600000], [5, sid(20), 500000]]);
    expect(global.rows[1]).toMatchObject({ country: null, countryName: "Unknown" });
    expect(Object.keys(global.rows[0]).sort()).toEqual(["avatarUrl", "country", "countryName", "itemCount", "personaName", "rank", "steamId", "totalUsdCents", "updatedAt"]);
    expect((await getBoard({ kind: "country", code: "DE" })).rows.map((r) => r.steamId)).toEqual([sid(24), sid(20)]);
    expect((await getBoard({ kind: "region", slug: "europe" })).rows.map((r) => r.steamId)).toEqual([sid(21), sid(24), sid(20)]);
    expect((await getBoard({ kind: "region", slug: "north-america" })).rows.map((r) => r.steamId)).toEqual([sid(22)]);
    expect((await getBoard({ kind: "global" }, 2)).rows).toHaveLength(2);
    const idx = await boardIndex();
    expect(idx).toMatchObject({ total: 5, unknown: 1 });
    expect(idx.countries).toEqual([{ code: "DE", name: "Germany", count: 2 }, { code: "FR", name: "France", count: 1 }, { code: "US", name: "United States", count: 1 }]);
    expect(idx.regions).toEqual([{ slug: "europe", name: "Europe", count: 3 }, { slug: "north-america", name: "North America", count: 1 }]);
  });

  it("resolves only lowercase codes that currently have an entry; everything else is a 404", async () => {
    await mkEntry(30, "DE", 500000);
    await mkEntry(31, "JP", 500000, { hiddenAt: new Date(), hiddenReason: "staff test" });
    expect(await resolveBoard("de")).toMatchObject({ scope: { kind: "country", code: "DE" }, name: "Germany", count: 1 });
    expect(await resolveBoard("europe")).toMatchObject({ scope: { kind: "region", slug: "europe" }, name: "Europe", count: 1 });
    for (const bad of ["fr", "jp", "asia", "DE", "Europe", "zz", "deu", "d", "unknown", "", "de/../x"]) expect(await resolveBoard(bad), bad).toBeNull();
  });

  it("keeps boards with fewer than 10 entries out of the sitemap", async () => {
    for (let i = 0; i < 9; i++) await mkEntry(40 + i, "SE", 100000 + i);
    expect(await indexableBoardPaths()).toEqual([]);
    expect((await sitemapUrls("pages")).some((u) => u.loc.includes("inventory-leaderboard"))).toBe(false);
    await mkEntry(49, "SE", 200000);
    expect(await indexableBoardPaths()).toEqual(["/inventory-leaderboard", "/inventory-leaderboard/europe", "/inventory-leaderboard/se"]);
    expect((await sitemapUrls("pages")).filter((u) => u.loc.includes("inventory-leaderboard")).map((u) => u.loc)).toEqual(["http://localhost:3000/inventory-leaderboard", "http://localhost:3000/inventory-leaderboard/europe", "http://localhost:3000/inventory-leaderboard/se"]);
    await setSetting("flag.inventory_lookup", false);
    expect((await sitemapUrls("pages")).some((u) => u.loc.includes("inventory-leaderboard"))).toBe(false);
  });
});

describe("exclusion and removal", () => {
  let U: User;
  beforeEach(async () => {
    await db.user.deleteMany({ where: { steamId: sid(50) } });
    U = await db.user.create({ data: { steamId: sid(50), personaName: "inv-test-owner", profileUrl: `https://steamcommunity.com/profiles/${sid(50)}` } });
    world.inv.set(sid(50), "public");
    world.profiles.set(sid(50), { vis: 3, country: "PL" });
  });

  it("lets a signed-in user remove their own account at once, and it is never re-added until they re-enable it", async () => {
    await recordLookup(sid(50), summary(sid(50), { countryCode: "PL" }), await valueInventory(sid(50), { pageDelayMs: 0 }), { userId: U.id });
    expect(await leaderboardStatus(sid(50))).toMatchObject({ listed: true, excluded: false, minUsdCents: 5000 });
    expect(await removeSelf(U)).toMatchObject({ listed: false, excluded: true, excludedBy: "self" });
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(50) } })).toBeNull();
    expect(await db.inventorySnapshot.findUnique({ where: { steamId: sid(50) } })).toBeNull();
    expect(await db.inventoryCrawlQueue.findUnique({ where: { steamId: sid(50) } })).toBeNull();
    // Lookups, seeding and the listing rule all refuse an excluded SteamID.
    expect(await recordLookup(sid(50), summary(sid(50)), await valueInventory(sid(50), { pageDelayMs: 0 }))).toBe("excluded");
    expect(await enqueueSeed(sid(50), { seed: true, force: true })).toBe(false);
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(50) } })).toBeNull();
    expect(await db.inventoryCrawlQueue.findUnique({ where: { steamId: sid(50) } })).toBeNull();
    // Staff cannot lift an exclusion the owner set.
    expect(await status(unexcludeAccount(actor, sid(50), "testing un-exclude"))).toBe(409);
    expect(await restoreSelf(U)).toMatchObject({ listed: true, excluded: false });
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(50) } })).toMatchObject({ country: "PL", userId: U.id, totalUsdCents: 5972 });
  });

  it("creates one support ticket per removal request, and one click by staff excludes the account", async () => {
    await mkEntry(51, "DE", 700000);
    const r = await requestRemoval(sid(51), "  Please remove this, it is my account.  ");
    expect(r.alreadyExcluded).toBe(false);
    const t = await db.ticket.findUnique({ where: { publicId: r.reference! }, include: { messages: true } });
    expect(t).toMatchObject({ category: "privacy", status: "OPEN", subject: `${REMOVAL_SUBJECT_PREFIX}${sid(51)}`, userId: null });
    expect(t!.messages[0].body).toContain("Please remove this, it is my account.");
    expect((await requestRemoval(sid(51), "again")).reference).toBe(r.reference);
    expect(await db.ticket.count({ where: { subject: `${REMOVAL_SUBJECT_PREFIX}${sid(51)}` } })).toBe(1);
    expect(await status(requestRemoval("12345", ""))).toBe(400);
    // A request alone removes nothing.
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(51) } })).not.toBeNull();

    expect(await status(excludeAccount(actor, sid(51), "no"))).toBe(400);
    expect(await excludeAccount(actor, sid(51), "Owner asked for removal")).toEqual({ steamId: sid(51), ticketsClosed: 1 });
    expect(audit.at(-1)).toEqual({ action: "inventory.exclude", reason: "Owner asked for removal" });
    expect((await db.ticket.findUnique({ where: { publicId: r.reference! } }))?.status).toBe("CLOSED");
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(51) } })).toBeNull();
    expect(await db.inventoryExclusion.findUnique({ where: { steamId: sid(51) } })).toMatchObject({ source: "staff", by: "inv-test-admin" });
    expect(await requestRemoval(sid(51), "")).toEqual({ reference: null, alreadyExcluded: true });
    world.inv.set(sid(51), "public");
    expect(await recordLookup(sid(51), summary(sid(51)), await valueInventory(sid(51), { pageDelayMs: 0 }))).toBe("excluded");
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(51) } })).toBeNull();
    expect(await status(unexcludeAccount(actor, sid(51), "x"))).toBe(400);
    await unexcludeAccount(actor, sid(51), "Excluded by mistake");
    expect(audit.at(-1)?.action).toBe("inventory.unexclude");
    expect(await db.inventoryExclusion.findUnique({ where: { steamId: sid(51) } })).toBeNull();
  });

  it("keeps a staff exclusion when the owner tries to re-enable, and hides / unhides with a reason", async () => {
    await excludeAccount(actor, sid(50), "Staff decision for the test");
    expect(await status(restoreSelf(U))).toBe(409);
    expect(await removeSelf(U)).toMatchObject({ excluded: true, excludedBy: "staff" });
    const e = await mkEntry(52, "DE", 700000);
    expect(await status(setEntryHidden(actor, e.id, true, ""))).toBe(400);
    await setEntryHidden(actor, e.id, true, "Offensive display name");
    expect(audit.at(-1)).toEqual({ action: "inventory.entry_hide", reason: "Offensive display name" });
    expect((await getBoard({ kind: "global" })).rows.some((r) => r.steamId === sid(52))).toBe(false);
    expect(await status(setEntryHidden(actor, e.id, true, "hide it again"))).toBe(409);
    await setEntryHidden(actor, e.id, false, "Name was changed");
    expect((await getBoard({ kind: "global" })).rows.some((r) => r.steamId === sid(52))).toBe(true);
    expect(await status(setEntryHidden(actor, "missing-id", true, "some reason"))).toBe(404);
  });

  it("deleting the CS2Police account removes the listing and excludes the SteamID", async () => {
    await recordLookup(sid(50), summary(sid(50)), await valueInventory(sid(50), { pageDelayMs: 0 }), { userId: U.id });
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: sid(50) } })).toBe(1);
    await deleteAccount(U.id);
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: sid(50) } })).toBe(0);
    expect(await db.inventorySnapshot.count({ where: { steamId: sid(50) } })).toBe(0);
    expect(await db.inventoryCrawlQueue.count({ where: { steamId: sid(50) } })).toBe(0);
    expect(await db.inventoryExclusion.findUnique({ where: { steamId: sid(50) } })).toMatchObject({ source: "system" });
  });
});

describe("inventory.discover", () => {
  const q = (n: number) => db.inventoryCrawlQueue.findUnique({ where: { steamId: sid(n) } });
  const run = () => discoverInventories({ delayMs: 0 });

  it("does nothing without seed accounts", async () => {
    expect(await run()).toEqual({ skipped: "no seed accounts" });
    expect(calls).toHaveLength(0);
    expect((await inventoryAdminStats()).queue.total).toBe(0);
  });

  it("values seeds, queues public friends one level deeper and never stores relationships after processing", async () => {
    expect(await addSeeds(actor, `${sid(100)} not-an-id`)).toEqual({ added: 1, skipped: 0, invalid: ["not-an-id"] });
    expect(audit.at(-1)?.action).toBe("inventory.seeds_add");
    world.inv.set(sid(100), "public");
    world.profiles.set(sid(100), { vis: 3, country: "DE" });
    world.friends.set(sid(100), [sid(101), sid(102), sid(103), "12345"]);
    await db.inventoryExclusion.create({ data: { steamId: sid(103), reason: "excluded before discovery", source: "staff" } });
    const r = await run();
    expect(r).toMatchObject({ processed: 1, valued: 1, listed: 1, queued: 2, stopped: "" });
    expect(await q(100)).toMatchObject({ status: "DONE", depth: 0, seed: true, discoveredFrom: null });
    expect(await q(101)).toMatchObject({ status: "PENDING", depth: 1, discoveredFrom: sid(100) });
    expect(await q(103)).toBeNull();
    expect((await getBoard({ kind: "country", code: "DE" })).rows.map((x) => x.steamId)).toEqual([sid(100)]);
    // 1 profile batch + 2 inventory pages + 1 friend list.
    expect(r.requests).toBe(4);
    expect(calls.every((c) => new URL(c.url).hostname === "api.steampowered.com")).toBe(true);

    // Second run resumes from the queue: 101 public and listed, 102 has a private profile (no inventory or friend request).
    world.inv.set(sid(101), "public"); world.profiles.set(sid(102), { vis: 1 });
    calls = [];
    const r2 = await run();
    expect(r2).toMatchObject({ processed: 2, valued: 1, listed: 1, private: 1 });
    expect(await q(101)).toMatchObject({ status: "DONE", discoveredFrom: null });
    expect(await q(102)).toMatchObject({ status: "PRIVATE", discoveredFrom: null });
    expect(count(`steamid=${sid(102)}`)).toBe(0);
    // 101's friend list is private (401): skipped, nothing queued.
    expect(count("GetFriendList")).toBe(1);
    expect(r2.queued).toBe(0);
    expect(await db.inventoryCrawlQueue.count({ where: { steamId: { startsWith: PREFIX }, discoveredFrom: { not: null } } })).toBe(0);
    expect(await run()).toEqual({ skipped: "nothing due in the queue" });
  });

  it("respects the depth limit", async () => {
    await setSetting("inventory.crawl_max_depth", 1);
    await enqueueSeed(sid(110), { seed: true });
    world.inv.set(sid(110), "public"); world.inv.set(sid(111), "public");
    world.friends.set(sid(110), [sid(111)]); world.friends.set(sid(111), [sid(112)]);
    await run();
    calls = [];
    await run();
    expect(await q(111)).toMatchObject({ status: "DONE", depth: 1 });
    // Depth 1 is the limit: its friend list is not even requested.
    expect(count("GetFriendList")).toBe(0);
    expect(await q(112)).toBeNull();
    // A row deeper than the limit is never picked up.
    await db.inventoryCrawlQueue.create({ data: { steamId: sid(113), depth: 2 } });
    expect(await run()).toEqual({ skipped: "nothing due in the queue" });
  });

  it("respects the per-run cap, the queue cap and the daily request cap", async () => {
    await setSetting("inventory.crawl_per_run", 2);
    await setSetting("inventory.crawl_queue_cap", 4);
    for (const n of [120, 121, 122]) { await enqueueSeed(sid(n), { seed: true }); world.inv.set(sid(n), "small"); }
    world.friends.set(sid(120), [sid(123), sid(124), sid(125)]);
    const r = await run();
    expect(r.processed).toBe(2);
    expect(await q(122)).toMatchObject({ status: "PENDING" });
    // Queue cap 4: three seeds + one friend, the other two friends are not queued.
    expect(await db.inventoryCrawlQueue.count({ where: { steamId: { startsWith: PREFIX } } })).toBe(4);
    expect(await enqueueSeed(sid(126))).toBe(false);
    // Small inventories are valued but stay off the board (below the minimum).
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: { startsWith: PREFIX } } })).toBe(0);

    const used = (await loadCrawlState()).requests;
    expect(used).toBeGreaterThan(0);
    await setSetting("inventory.crawl_daily_cap", used);
    calls = [];
    expect(await run()).toEqual({ skipped: "daily Steam request cap reached" });
    expect(await refreshLeaderboard({ delayMs: 0, maxAgeMs: 0 })).toEqual({ skipped: "daily Steam request cap reached" });
    expect(calls).toHaveLength(0);
  });

  it("stops on the first 429, backs off exponentially and resumes afterwards", async () => {
    for (const n of [130, 131, 132]) await enqueueSeed(sid(n), { seed: true });
    world.inv.set(sid(130), "public"); world.inv.set(sid(131), "429"); world.inv.set(sid(132), "public");
    const r = await run();
    expect(r).toMatchObject({ processed: 2, valued: 1, stopped: "429 from Steam" });
    // The 429 is not retried and nothing after it is requested.
    expect(count(`steamid=${sid(131)}`)).toBe(1);
    expect(count(`steamid=${sid(132)}`)).toBe(0);
    expect(await q(131)).toMatchObject({ status: "PENDING" });
    expect(await q(132)).toMatchObject({ status: "PENDING" });
    const st = await loadCrawlState();
    expect(st.backoffStep).toBe(1);
    const wait1 = Date.parse(st.nextAllowedAt!) - Date.now();
    expect(wait1).toBeGreaterThan(14 * 60_000);
    expect(wait1).toBeLessThanOrEqual(15 * 60_000);
    expect(st.last429At).not.toBeNull();

    calls = [];
    expect(await run()).toMatchObject({ skipped: "backing off after a 429 from Steam" });
    expect(await refreshLeaderboard({ delayMs: 0, maxAgeMs: 0 })).toMatchObject({ skipped: "backing off after a 429 from Steam" });
    expect(calls).toHaveLength(0);

    // Backoff elapsed, Steam still answers 429: the wait doubles.
    const elapse = async () => {
      const s = await loadCrawlState();
      await db.setting.update({ where: { key: "inventory.crawl.state" }, data: { value: { ...s, nextAllowedAt: new Date(Date.now() - 1000).toISOString() } } });
      await db.inventoryCrawlQueue.updateMany({ where: { steamId: { startsWith: PREFIX } }, data: { nextAttemptAt: null } });
    };
    await elapse();
    expect(await run()).toMatchObject({ stopped: "429 from Steam" });
    const st2 = await loadCrawlState();
    expect(st2.backoffStep).toBe(2);
    expect(Date.parse(st2.nextAllowedAt!) - Date.now()).toBeGreaterThan(29 * 60_000);

    // Steam recovers: the queue resumes where it stopped and the backoff resets.
    await elapse();
    world.inv.set(sid(131), "public");
    expect(await run()).toMatchObject({ processed: 2, valued: 2, listed: 2, stopped: "" });
    expect(await q(131)).toMatchObject({ status: "DONE" });
    expect(await q(132)).toMatchObject({ status: "DONE" });
    expect((await loadCrawlState()).backoffStep).toBe(0);
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: { in: [sid(130), sid(131), sid(132)] } } })).toBe(3);
  });

  it("backs off on a 429 from the friend list as well, and gives up on an account after repeated errors", async () => {
    await enqueueSeed(sid(140), { seed: true });
    world.inv.set(sid(140), "public"); world.friends.set(sid(140), "429");
    expect(await run()).toMatchObject({ stopped: "429 from Steam", listed: 1 });
    expect((await loadCrawlState()).backoffStep).toBe(1);
    await db.setting.deleteMany({ where: { key: "inventory.crawl.state" } });
    await enqueueSeed(sid(141), { seed: true });
    world.inv.set(sid(141), "500");
    for (let i = 0; i < 3; i++) { await run(); await db.inventoryCrawlQueue.updateMany({ where: { steamId: sid(141) }, data: { nextAttemptAt: null } }); breakerReport("steam_inventory", true); }
    expect(await q(141)).toMatchObject({ status: "ERROR", attempts: 3 });
    expect(await run()).toEqual({ skipped: "nothing due in the queue" });
  });

  it("never crawls an excluded account that is already queued", async () => {
    await enqueueSeed(sid(150), { seed: true });
    await db.inventoryExclusion.create({ data: { steamId: sid(150), reason: "excluded after queueing", source: "staff" } });
    world.inv.set(sid(150), "public");
    await run();
    expect(await q(150)).toBeNull();
    expect(count("GetInventoryItemsWithDescriptions")).toBe(0);
    expect(count("GetFriendList")).toBe(0);
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: sid(150) } })).toBe(0);
  });
});

describe("inventory.leaderboard_refresh", () => {
  it("re-values listed accounts oldest first and drops private, below-minimum and excluded ones", async () => {
    const old = new Date(Date.now() - 48 * 3600_000);
    await mkEntry(200, "DE", 111, { checkedAt: old });
    await mkEntry(201, "DE", 700000, { checkedAt: old });
    await mkEntry(202, "FR", 700000, { checkedAt: old });
    await mkEntry(203, "US", 700000, { checkedAt: old });
    await mkEntry(204, "US", 700000, { checkedAt: old });
    await mkEntry(205, "SE", 700000, { checkedAt: old });
    await mkEntry(206, "SE", 700000, { checkedAt: new Date() });
    world.inv.set(sid(200), "public"); world.profiles.set(sid(200), { vis: 3, country: "AT" });
    world.inv.set(sid(202), "small");
    world.inv.set(sid(203), "public"); world.profiles.set(sid(203), { vis: 1 });
    world.inv.set(sid(204), "500");
    await db.inventoryExclusion.create({ data: { steamId: sid(205), reason: "excluded", source: "staff" } });
    const r = await refreshLeaderboard({ delayMs: 0 });
    expect(r).toMatchObject({ checked: 5, updated: 1, removed: 4, skipped: 1, stopped: "" });
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(200) } })).toMatchObject({ totalUsdCents: 5972, itemCount: 9, country: "AT" });
    for (const n of [201, 202, 203, 205]) expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(n) } }), String(n)).toBeNull();
    // A Steam error changes nothing; a recently checked entry is not requested at all.
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(204) } })).toMatchObject({ totalUsdCents: 700000 });
    expect(count(`steamid=${sid(206)}`)).toBe(0);
    expect(count("steamcommunity.com")).toBe(0);
    expect(await refreshLeaderboard({ delayMs: 0 })).toEqual({ skipped: "nothing due" });
  });

  it("stops on a 429 and shares the backoff with discovery", async () => {
    await mkEntry(210, "DE", 700000, { checkedAt: null });
    await mkEntry(211, "DE", 700000, { checkedAt: null });
    world.inv.set(sid(210), "429"); world.inv.set(sid(211), "429");
    expect(await refreshLeaderboard({ delayMs: 0 })).toMatchObject({ stopped: "429 from Steam", checked: 1 });
    expect(count("GetInventoryItemsWithDescriptions")).toBe(1);
    await enqueueSeed(sid(212), { seed: true });
    expect(await discoverInventories({ delayMs: 0 })).toMatchObject({ skipped: "backing off after a 429 from Steam" });
    expect(await db.inventoryLeaderboardEntry.count({ where: { steamId: { in: [sid(210), sid(211)] } } })).toBe(2);
  });
});

describe("public API routes", () => {
  const post = (path: string, body: unknown) => new NextRequest(`http://localhost:3000${path}`, { method: "POST", headers: { origin: "http://localhost:3000", "content-type": "application/json", "x-forwarded-for": "203.0.113.77" }, body: JSON.stringify(body) });

  it("POST /api/inventory values a public inventory, lists it, and is a 404 behind the kill switch", async () => {
    const { POST } = await import("@/app/api/inventory/route");
    world.inv.set(sid(300), "public"); world.profiles.set(sid(300), { vis: 3, country: "NL" });
    const res = await POST(post("/api/inventory", { input: `https://steamcommunity.com/profiles/${sid(300)}` }), { params: Promise.resolve({}) });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j).toMatchObject({ steamId: sid(300), profile: { personaName: "inv-test-0300" }, inventory: { ok: true, totalUsdCents: 5972 }, viewer: { signedIn: false, self: false, leaderboard: null } });
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(300) } })).toMatchObject({ country: "NL", totalUsdCents: 5972 });

    const priv = await POST(post("/api/inventory", { input: sid(301) }), { params: Promise.resolve({}) });
    expect(priv.status).toBe(200);
    expect((await priv.json()).inventory).toMatchObject({ ok: false, state: "private" });
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: sid(301) } })).toBeNull();

    expect((await POST(post("/api/inventory", { input: "not a steam id !!" }), { params: Promise.resolve({}) })).status).toBe(400);
    const cross = new NextRequest("http://localhost:3000/api/inventory", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ input: sid(300) }) });
    expect((await POST(cross, { params: Promise.resolve({}) })).status).toBe(403);

    await setSetting("flag.inventory_lookup", false);
    calls = [];
    expect((await POST(post("/api/inventory", { input: sid(300) }), { params: Promise.resolve({}) })).status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("POST /api/inventory/removal creates a removal ticket; the leaderboard route needs a session", async () => {
    const { POST } = await import("@/app/api/inventory/removal/route");
    const res = await POST(post("/api/inventory/removal", { input: sid(310), note: "Not comfortable being listed." }), { params: Promise.resolve({}) });
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j).toMatchObject({ ok: true, steamId: sid(310), alreadyExcluded: false });
    expect(await db.ticket.findUnique({ where: { publicId: j.reference } })).toMatchObject({ category: "privacy", subject: `${REMOVAL_SUBJECT_PREFIX}${sid(310)}` });
    expect((await POST(post("/api/inventory/removal", { input: "12" }), { params: Promise.resolve({}) })).status).toBe(400);

    const board = await import("@/app/api/inventory/leaderboard/route");
    const del = new NextRequest("http://localhost:3000/api/inventory/leaderboard", { method: "DELETE", headers: { origin: "http://localhost:3000" } });
    expect((await board.DELETE(del, { params: Promise.resolve({}) })).status).toBe(401);
    expect((await board.POST(post("/api/inventory/leaderboard", {}), { params: Promise.resolve({}) })).status).toBe(401);
    const get = await board.GET(new NextRequest("http://localhost:3000/api/inventory/leaderboard"), { params: Promise.resolve({}) });
    expect(await get.json()).toEqual({ signedIn: false, status: null });
  });
});
