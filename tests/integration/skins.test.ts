import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.95" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const auth: { user: { id: string; steamId: string } | null } = { user: null };
vi.mock("@/lib/session", async (orig) => {
  const real = await orig<typeof import("@/lib/session")>();
  return {
    ...real,
    getAuth: async () => (auth.user ? { user: auth.user, session: {} } : null),
    requireUser: async () => { if (!auth.user) throw new real.HttpError(401, "Sign in", "auth"); return { user: auth.user, session: {} }; },
  };
});

// Never a real key: every outbound call in this file is answered by the fetch stub below.
process.env.STEAM_API_KEY = "TEST-KEY-NOT-REAL";

import { NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { breakerReport } from "@/lib/usage";
import { refreshPrices } from "@/lib/prices";
import { snapshotPrices, priceHistory, pricesOnDay, utcDay, addDays, archivedHistory, unpackArchive, SNAPSHOT_RETENTION_DAYS, DAILY_WINDOW_DAYS } from "@/lib/skins/history";
import { evaluateAlerts, unsubscribeToken, MAX_FIRES_PER_USER_RUN } from "@/lib/skins/alerts";
import { ALERTS_MAX, addAlert, addHolding, addListItem, portfolioView } from "@/lib/skins/portfolio";
import { importCatalog, indexableCatalog, resetCatalogCache } from "@/lib/skins/catalog";
import { importInventory, resetInventoryRequestCache, valueHistory, valueInventory } from "@/lib/inventory";
import { deleteAccount, exportUserData } from "@/lib/account";
import { sitemapChildren, sitemapUrls } from "@/lib/sitemap";
import * as portfolioRoute from "@/app/api/skins/portfolio/route";
import * as importRoute from "@/app/api/inventory/import/route";
import * as unsubRoute from "@/app/api/skins/unsubscribe/route";
import { COMMUNITY_FULL, EXPECTED, OFFICIAL_PAGE_1, OFFICIAL_PAGE_2, PRICE_NAMES, SKINPORT_ITEMS } from "../fixtures/inventory";
import type { SkinDataset, StickerDataset } from "@/tools/research/shared";

const PREFIX = "765611980000950";
const sid = (n: number) => `${PREFIX}${String(n).padStart(2, "0")}`;
const AK = "AK-47 | Redline (Field-Tested)"; // fixture: suggested $12.34
const CASE = "Kilowatt Case"; // fixture: suggested $0.57
const J = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
let skinport: unknown = SKINPORT_ITEMS;
let inventoryCalls = 0;

let A: User, B: User, C: User;
const ORIGIN = "http://localhost:3000";
const req = (url: string, method: string, body?: unknown, raw = false) =>
  new NextRequest(new URL(url, ORIGIN), { method, headers: { origin: ORIGIN, "content-type": raw ? "text/plain" : "application/json" }, body: body === undefined ? undefined : raw ? String(body) : JSON.stringify(body) });
const ctx = { params: Promise.resolve({}) };

async function wipeUsers() {
  const users = await db.user.findMany({ where: { steamId: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.priceAlert.deleteMany({ where: { userId: { in: ids } } });
  await db.skinListItem.deleteMany({ where: { userId: { in: ids } } });
  await db.portfolioHolding.deleteMany({ where: { userId: { in: ids } } });
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  await db.inventoryExclusion.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}
async function cleanup() {
  await wipeUsers();
  await db.inventoryValuePoint.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventorySnapshot.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventoryLeaderboardEntry.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.inventoryCrawlQueue.deleteMany({ where: { steamId: { startsWith: PREFIX } } });
  await db.priceSnapshot.deleteMany({ where: { marketHashName: { in: [...PRICE_NAMES, "Synthetic Old Item"] } } });
  await db.priceDayArchive.deleteMany({});
  await db.itemPrice.deleteMany({ where: { marketHashName: { in: PRICE_NAMES } } });
  await db.setting.deleteMany({ where: { key: { in: ["prices.skinport.last", "prices.snapshot.last", "catalog.version"] } } });
  await db.skinCatalogItem.deleteMany({ where: { datasetVersion: "test-catalog" } });
  await db.rateLimit.deleteMany({ where: { OR: [{ key: { startsWith: "inv-import:" } }, { key: { startsWith: "skins-portfolio:" } }, { key: { startsWith: "inventory:" } }] } });
}

beforeAll(async () => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const u = new URL(String(input));
    if (u.hostname === "api.skinport.com") return skinport === "500" ? new Response("", { status: 500 }) : J(skinport);
    if (u.hostname === "api.steampowered.com" && u.pathname.includes("GetInventoryItemsWithDescriptions")) {
      inventoryCalls++;
      await new Promise((r) => setTimeout(r, 20));
      return J(u.searchParams.get("start_assetid") === "12" ? OFFICIAL_PAGE_2 : OFFICIAL_PAGE_1);
    }
    throw new Error(`unexpected outbound request ${u.href}`);
  });
  for (const p of ["skinport", "steam_inventory", "steam_community"]) breakerReport(p, true);
  await cleanup();
  await refreshPrices({ minItems: 1 });
  A = await db.user.create({ data: { steamId: sid(1), personaName: "skins A", email: "a@example.invalid", emailVerifiedAt: new Date() } });
  B = await db.user.create({ data: { steamId: sid(2), personaName: "skins B" } });
  C = await db.user.create({ data: { steamId: sid(3), personaName: "skins C" } });
});
afterAll(async () => { await cleanup(); vi.unstubAllGlobals(); });

describe("daily price snapshots", () => {
  it("records one row per priced item per day, idempotently, and never from stale prices", async () => {
    const today = utcDay();
    const r1 = await snapshotPrices();
    expect(r1).toMatchObject({ day: today });
    const rows = await db.priceSnapshot.findMany({ where: { marketHashName: { in: PRICE_NAMES } } });
    // Per-item rows: priced items worth at least $5 (default). The $0.57 case is followed by nobody yet, so it is only
    // in the archive; the unlisted (unpriced) item is recorded nowhere.
    expect(rows.map((r) => r.marketHashName).sort()).toEqual(["2025 Service Medal", "AK-47 | Redline (Field-Tested)", "AWP | Asiimov (Battle-Scarred)"]);
    const archive = await db.priceDayArchive.findUniqueOrThrow({ where: { day_source: { day: new Date(`${today}T00:00:00Z`), source: "skinport" } } });
    const packed = unpackArchive(archive.data).filter((r) => PRICE_NAMES.includes(r[0]));
    expect(packed.map((r) => r[0]).sort()).toEqual(["2025 Service Medal", "AK-47 | Redline (Field-Tested)", "AWP | Asiimov (Battle-Scarred)", "Kilowatt Case"]);
    expect(packed.find((r) => r[0] === CASE)).toEqual([CASE, 52, 57, 58, 9000]);
    expect((await archivedHistory(CASE, 5)).map((p) => p.row[2])).toEqual([57]);
    // Once a user follows the cheap case it gets per-item rows too.
    const follow = await db.skinListItem.create({ data: { userId: A.id, kind: "wish", marketHashName: CASE } });
    await db.priceSnapshot.deleteMany({ where: { marketHashName: { in: PRICE_NAMES } } });
    await snapshotPrices();
    expect(await db.priceSnapshot.count({ where: { marketHashName: CASE } })).toBe(1);
    await db.skinListItem.delete({ where: { id: follow.id } });
    const ak = rows.find((r) => r.marketHashName === AK)!;
    expect(ak).toMatchObject({ suggestedUsdCents: 1234, minUsdCents: 1190, medianUsdCents: 1350, quantity: 420, currency: "USD", source: "skinport" });
    // Second run the same day: nothing new, nothing overwritten.
    await db.itemPrice.update({ where: { marketHashName: AK }, data: { suggestedUsdCents: 9999 } });
    const r2 = await snapshotPrices();
    expect(r2).toMatchObject({ day: today, written: 0 });
    expect((await db.priceSnapshot.findFirst({ where: { marketHashName: AK } }))!.suggestedUsdCents).toBe(1234);
    await db.itemPrice.update({ where: { marketHashName: AK }, data: { suggestedUsdCents: 1234 } });
  });

  it("a failed provider refresh changes neither prices nor history", async () => {
    skinport = [];
    await expect(refreshPrices({ minItems: 1 })).rejects.toThrow();
    skinport = "500";
    await expect(refreshPrices({ minItems: 1 })).rejects.toThrow();
    skinport = SKINPORT_ITEMS;
    expect((await db.itemPrice.findUnique({ where: { marketHashName: AK } }))!.suggestedUsdCents).toBe(1234);
    // Prices older than the freshness window: the snapshot job refuses to record them.
    const last = await db.setting.findUniqueOrThrow({ where: { key: "prices.skinport.last" } });
    await db.setting.update({ where: { key: "prices.skinport.last" }, data: { value: { at: new Date(Date.now() - 7 * 3600_000).toISOString(), items: 5 } } });
    expect(await snapshotPrices(new Date(Date.now() + 86400_000))).toHaveProperty("skipped");
    await db.setting.update({ where: { key: "prices.skinport.last" }, data: { value: last.value as object } });
  });

  it("reads history and past prices, and prunes rows past retention", async () => {
    const today = utcDay();
    await db.priceSnapshot.createMany({ data: [
      { marketHashName: AK, day: new Date(`${addDays(today, -1)}T00:00:00Z`), suggestedUsdCents: 1000, minUsdCents: 990 },
      { marketHashName: AK, day: new Date(`${addDays(today, -8)}T00:00:00Z`), suggestedUsdCents: null, minUsdCents: 800 },
      { marketHashName: "Synthetic Old Item", day: new Date(`${addDays(today, -SNAPSHOT_RETENTION_DAYS - 1)}T00:00:00Z`), suggestedUsdCents: 1 },
    ] });
    // Past the daily window only Mondays are kept: find one Monday and the Tuesday after it.
    let mon = addDays(today, -DAILY_WINDOW_DAYS - 10);
    while (new Date(`${mon}T00:00:00Z`).getUTCDay() !== 1) mon = addDays(mon, -1);
    await db.priceSnapshot.createMany({ data: [
      { marketHashName: "Synthetic Old Item", day: new Date(`${mon}T00:00:00Z`), suggestedUsdCents: 2 },
      { marketHashName: "Synthetic Old Item", day: new Date(`${addDays(mon, 1)}T00:00:00Z`), suggestedUsdCents: 3 },
    ] });
    const h = await priceHistory(AK);
    expect(h.map((p) => p.cents)).toEqual([800, 1000, 1234]);
    expect((await pricesOnDay([AK], addDays(today, -1))).get(AK)).toBe(1000);
    // No snapshot exactly 7 days ago: the closest earlier day within two days is used.
    expect((await pricesOnDay([AK], addDays(today, -7))).get(AK)).toBe(800);
    expect((await pricesOnDay([AK], addDays(today, -30))).get(AK)).toBeUndefined();
    await snapshotPrices();
    const left = await db.priceSnapshot.findMany({ where: { marketHashName: "Synthetic Old Item" } });
    expect(left.map((r) => r.suggestedUsdCents)).toEqual([2]);
  });
});

describe("inventory value history", () => {
  beforeEach(() => resetInventoryRequestCache());

  it("appends a point for every successful valuation, not for cached answers; concurrent lookups share one Steam request", async () => {
    const id = sid(20);
    inventoryCalls = 0;
    const [r1, r2] = await Promise.all([valueInventory(id), valueInventory(id)]);
    expect(r1).toEqual(r2);
    expect(inventoryCalls).toBe(2); // one lookup = two pages, not four
    expect(r1.ok && r1.totalUsdCents).toBe(EXPECTED.totalUsdCents);
    await valueInventory(id); // cached: no new point
    await valueInventory(id, { fresh: true });
    const pts = await db.inventoryValuePoint.findMany({ where: { steamId: id }, orderBy: { at: "asc" } });
    expect(pts).toHaveLength(2);
    expect(pts[0]).toMatchObject({ totalUsdCents: EXPECTED.totalUsdCents, itemCount: EXPECTED.itemCount, pricedCount: EXPECTED.pricedCount, source: "steam_api" });
  });

  it("imports pasted JSON: one-off for anonymous visitors, saved privately for the signed-in owner, refused when it names another account", async () => {
    const anon = await importInventory(JSON.stringify(COMMUNITY_FULL), null);
    expect(anon).toMatchObject({ ok: true, saved: false });
    expect(anon.ok && anon.valuation).toMatchObject({ source: "import", totalUsdCents: EXPECTED.totalUsdCents, itemCount: EXPECTED.itemCount });
    expect(await db.inventoryValuePoint.count({ where: { source: "import", steamId: { startsWith: PREFIX } } })).toBe(0);

    const other = await importInventory(JSON.stringify({ ...COMMUNITY_FULL, steamid: sid(2) }), { id: A.id, steamId: A.steamId });
    expect(other).toMatchObject({ ok: true, saved: false, reason: expect.stringContaining("different Steam account") });
    expect(await db.inventoryValuePoint.count({ where: { steamId: { in: [A.steamId, B.steamId] }, source: "import" } })).toBe(0);

    const own = await importInventory(JSON.stringify({ ...COMMUNITY_FULL, steamid: A.steamId }), { id: A.id, steamId: A.steamId });
    expect(own).toMatchObject({ ok: true, saved: true });
    expect(own.ok && own.history.map((h) => h.source)).toEqual(["import"]);
    // Imports are never the public snapshot, never on the leaderboard, and hidden from public history.
    expect(await db.inventorySnapshot.findUnique({ where: { steamId: A.steamId } })).toBeNull();
    expect(await db.inventoryLeaderboardEntry.findUnique({ where: { steamId: A.steamId } })).toBeNull();
    expect(await valueHistory(A.steamId)).toEqual([]);
    expect(await valueHistory(A.steamId, { includeImports: true })).toHaveLength(1);
  });

  it("import route: size limit, same-origin, and the owner check", async () => {
    auth.user = { id: B.id, steamId: B.steamId };
    const ok = await importRoute.POST(req("/api/inventory/import", "POST", JSON.stringify(COMMUNITY_FULL), true), ctx);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ saved: true, inventory: { source: "import" } });
    const bad = await importRoute.POST(req("/api/inventory/import", "POST", "{nope", true), ctx);
    expect(bad.status).toBe(400);
    const evil = new NextRequest(new URL("/api/inventory/import", ORIGIN), { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" });
    expect((await importRoute.POST(evil, ctx)).status).toBe(403);
    auth.user = null;
  });
});

describe("portfolio, lists and alerts: authorization and limits", () => {
  it("requires sign-in and keeps users apart", async () => {
    auth.user = null;
    expect((await portfolioRoute.GET(req("/api/skins/portfolio", "GET"), ctx)).status).toBe(401);
    auth.user = { id: A.id, steamId: A.steamId };
    expect((await portfolioRoute.POST(req("/api/skins/portfolio", "POST", { type: "holding", data: { marketHashName: AK, quantity: 2, unitCostUsdCents: 1000, acquiredAt: "2026-11-01" } }), ctx)).status).toBe(201);
    expect((await portfolioRoute.POST(req("/api/skins/portfolio", "POST", { type: "list", data: { kind: "wish", marketHashName: CASE.toLowerCase(), targetUsdCents: 60 } }), ctx)).status).toBe(201);
    const mine = await (await portfolioRoute.GET(req("/api/skins/portfolio", "GET"), ctx)).json();
    expect(mine.holdings).toHaveLength(1);
    expect(mine.lists[0]).toMatchObject({ marketHashName: CASE, reached: true }); // exact stored name; $0.57 ≤ $0.60
    expect(mine.summary).toMatchObject({ openCostCents: 2000, openValueCents: 2468, unrealizedCents: 468 });
    const hid = mine.holdings[0].id;

    auth.user = { id: B.id, steamId: B.steamId };
    const theirs = await (await portfolioRoute.GET(req("/api/skins/portfolio", "GET"), ctx)).json();
    expect(theirs.holdings).toHaveLength(0);
    expect(theirs.lists).toHaveLength(0);
    expect((await portfolioRoute.DELETE(req(`/api/skins/portfolio?type=holding&id=${hid}`, "DELETE"), ctx)).status).toBe(404);
    expect((await portfolioRoute.PATCH(req("/api/skins/portfolio", "PATCH", { type: "holding", id: hid, data: { marketHashName: AK, quantity: 1, unitCostUsdCents: 1 } }), ctx)).status).toBe(404);
    expect((await portfolioRoute.POST(req("/api/skins/portfolio", "POST", { type: "alert", data: { kind: "wishlist", listItemId: mine.lists[0].id } }), ctx)).status).toBe(404);
    expect(await db.portfolioHolding.count({ where: { id: hid } })).toBe(1);

    auth.user = { id: A.id, steamId: A.steamId };
    const sold = await portfolioRoute.PATCH(req("/api/skins/portfolio", "PATCH", { type: "holding", id: hid, data: { marketHashName: AK, quantity: 2, unitCostUsdCents: 1000, soldAt: "2026-12-05", saleUnitUsdCents: 1500, saleFeesUsdCents: 300 } }), ctx);
    expect((await sold.json()).summary).toMatchObject({ realizedCents: 700, soldCount: 1, openCount: 0 });
    expect((await portfolioRoute.POST(req("/api/skins/portfolio", "POST", { type: "list", data: { kind: "watch", marketHashName: "Not A Real Item" } }), ctx)).status).toBe(400);
    expect((await portfolioRoute.POST(req("/api/skins/portfolio", "POST", { type: "list", data: { kind: "watch", marketHashName: AK } }), { params: Promise.resolve({}) })).status).toBe(201);
    auth.user = null;
  });

  it("caps alerts per user", async () => {
    for (let i = 0; i < ALERTS_MAX; i++) await addAlert(C.id, { kind: "above", marketHashName: AK, thresholdUsdCents: 100_000 + i, email: false });
    await expect(addAlert(C.id, { kind: "above", marketHashName: AK, thresholdUsdCents: 1, email: false })).rejects.toMatchObject({ status: 409 });
    await db.priceAlert.deleteMany({ where: { userId: C.id } });
  });
});

describe("price alert evaluation", () => {
  beforeEach(async () => {
    await db.priceAlert.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
    await db.notification.deleteMany({ where: { userId: { in: [A.id, B.id, C.id] } } });
  });

  it("fires once per crossing, re-arms when the condition clears, and respects the cooldown", async () => {
    const a = await addAlert(A.id, { kind: "below", marketHashName: AK, thresholdUsdCents: 1300, email: true });
    const t0 = new Date();
    expect(await evaluateAlerts(t0)).toMatchObject({ fired: 1 });
    const n = await db.notification.findMany({ where: { userId: A.id, type: "price_alert" } });
    expect(n).toHaveLength(1);
    // A has a verified email and opted in for this alert: queued for email, with an unsubscribe link.
    expect(n[0]).toMatchObject({ channel: "email", status: "PENDING" });
    expect(n[0].body).toContain(`/skins/portfolio/unsubscribe?a=${a.id}&t=${unsubscribeToken(a.id)}`);
    expect(n[0].body).toMatch(/not an offer/);
    expect(await evaluateAlerts(new Date(t0.getTime() + 60_000))).toMatchObject({ fired: 0 }); // still below: no repeat
    await db.itemPrice.update({ where: { marketHashName: AK }, data: { suggestedUsdCents: 1400 } });
    expect(await evaluateAlerts(new Date(t0.getTime() + 120_000))).toMatchObject({ fired: 0, rearmed: 1 });
    await db.itemPrice.update({ where: { marketHashName: AK }, data: { suggestedUsdCents: 1234 } });
    expect(await evaluateAlerts(new Date(t0.getTime() + 180_000))).toMatchObject({ fired: 0 }); // crossed again inside the cooldown
    // Once the cooldown has passed (simulated by moving the last firing back), it fires again.
    await db.priceAlert.update({ where: { id: a.id }, data: { lastFiredAt: new Date(t0.getTime() - 13 * 3600_000) } });
    expect(await evaluateAlerts(new Date(t0.getTime() + 240_000))).toMatchObject({ fired: 1 });
    // Without opting in to email (or without a verified address) the notification is in-app only.
    await addAlert(B.id, { kind: "above", marketHashName: CASE, thresholdUsdCents: 50, email: true });
    await evaluateAlerts(new Date(t0.getTime() + 300_000));
    expect(await db.notification.findFirst({ where: { userId: B.id } })).toMatchObject({ channel: "inapp", status: "SENT" });
  });

  it("evaluates % change against recorded snapshots and wishlist targets", async () => {
    const today = utcDay();
    await db.priceSnapshot.upsert({ where: { marketHashName_day_source: { marketHashName: CASE, day: new Date(`${addDays(today, -1)}T00:00:00Z`), source: "skinport" } }, create: { marketHashName: CASE, day: new Date(`${addDays(today, -1)}T00:00:00Z`), suggestedUsdCents: 50 }, update: { suggestedUsdCents: 50 } });
    await addAlert(A.id, { kind: "change", marketHashName: CASE, pct: 10, window: "24h", direction: "up", email: false }); // 50 → 57 = +14%
    await addAlert(A.id, { kind: "change", marketHashName: CASE, pct: 10, window: "7d", direction: "any", email: false }); // no 7-day-old snapshot: cannot tell
    const wish = await addListItem(A.id, { kind: "wish", marketHashName: AK, targetUsdCents: 1300 });
    await addAlert(A.id, { kind: "wishlist", listItemId: wish.id, email: false });
    const r = await evaluateAlerts();
    expect(r).toMatchObject({ fired: 2, noPrice: 1 });
    const subjects = (await db.notification.findMany({ where: { userId: A.id } })).map((x) => x.subject).sort();
    expect(subjects).toEqual([`Price alert: ${AK} reached your wishlist target`, `Price alert: ${CASE} moved by your alert percentage`]);
  });

  it("limits notifications per user per run and skips evaluation on stale prices", async () => {
    for (let i = 0; i < MAX_FIRES_PER_USER_RUN + 3; i++) await db.priceAlert.create({ data: { userId: C.id, kind: "above", marketHashName: CASE, thresholdUsdCents: 1 + i } });
    expect(await evaluateAlerts()).toMatchObject({ fired: MAX_FIRES_PER_USER_RUN });
    expect(await evaluateAlerts(new Date(Date.now() + 8 * 3600_000))).toHaveProperty("skipped");
  });

  it("unsubscribe link stops emails only with a valid token", async () => {
    const a = await addAlert(A.id, { kind: "above", marketHashName: AK, thresholdUsdCents: 1, email: true });
    expect((await unsubRoute.POST(req("/api/skins/unsubscribe", "POST", { a: a.id, t: "x".repeat(40) }), ctx)).status).toBe(400);
    expect((await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } })).email).toBe(true);
    expect((await unsubRoute.POST(req("/api/skins/unsubscribe", "POST", { a: a.id, t: unsubscribeToken(a.id) }), ctx)).status).toBe(200);
    expect((await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } })).email).toBe(false);
  });
});

describe("skin and sticker reference pages in the sitemaps", () => {
  const meta = { repo: "ByMykel/CSGO-API", commit: "1".repeat(40), fetchedAt: "2026-12-09", file: "x" };
  const skins: SkinDataset = { v: 1, source: meta, rarities: [{ name: "Classified", color: "#d32ce6" }], sources: ["Phoenix Case"], rows: [
    { n: "AK-47 | Redline", w: "AK-47", f: "Redline", c: "Rifles", r: 0, lo: 0.1, hi: 0.7, st: 1, sv: 0, wr: 0b00100, col: [], cr: [0], ph: [], img: "e:redline", pi: 282 },
    { n: "Zz Thin | Unpriced", w: "P250", f: "Thin", c: "Pistols", r: 0, lo: null, hi: null, st: 0, sv: 0, wr: 1, col: [], cr: [], ph: [], img: "e:thin", pi: 9001 },
    { n: "Zz Ghost | No Image", w: "P250", f: "Ghost", c: "Pistols", r: 0, lo: null, hi: null, st: 0, sv: 0, wr: 1, col: [], cr: [], ph: [], img: "", pi: 9002 },
  ] };
  const stickers: StickerDataset = { v: 1, source: meta, rarities: [{ name: "High Grade", color: "#4b69ff" }], types: ["Event"], tournaments: ["Test Major"], effects: ["Other"], sources: ["Test Capsule"], rows: [[900001, "Zz Unpriced Sticker", 0, 0, 0, 0, 0, "c:x.png"]] };

  it("lists only indexable pages, in numbered chunks", async () => {
    const backup = await db.skinCatalogItem.findMany();
    try {
      await db.skinCatalogItem.deleteMany({});
      await importCatalog({ force: true, data: { skins, stickers } });
      await db.skinCatalogItem.updateMany({ data: { datasetVersion: "test-catalog" } });
      expect(await importCatalog({ data: { skins, stickers } })).toHaveProperty("skipped");
      resetCatalogCache();
      const idx = await indexableCatalog();
      // Redline: priced (fixture) + case + float range. Thin skin: image only. No-image skin: nothing. Sticker: no price.
      expect(idx.skin.map((x) => x.slug)).toEqual(["ak-47-redline"]);
      expect(idx.sticker).toEqual([]);
      expect(await sitemapChildren()).toContain("skins-1");
      expect(await sitemapChildren()).not.toContain("stickers-1");
      // Skin details are hidden from Google for now (src/lib/google-focus.ts); the hub stays listed.
      expect(await sitemapUrls("skins-1")).toEqual([]);
      expect(await sitemapUrls("skins-2")).toEqual([]);
      expect((await sitemapUrls("pages")).map((u) => new URL(u.loc).pathname)).toContain("/skins");
      // The sticker hub is listed once the catalogue is imported, even while sticker detail pages are noindex.
      expect((await sitemapUrls("pages")).map((u) => new URL(u.loc).pathname)).toContain("/stickers");
    } finally {
      await db.skinCatalogItem.deleteMany({});
      if (backup.length) await db.skinCatalogItem.createMany({ data: backup });
      await db.setting.deleteMany({ where: { key: "catalog.version" } });
      resetCatalogCache();
    }
  });
});

describe("account export and deletion", () => {
  it("exports and erases skin data", async () => {
    await addHolding(C.id, { marketHashName: AK, quantity: 1, unitCostUsdCents: 500 });
    await addListItem(C.id, { kind: "watch", marketHashName: CASE });
    await addAlert(C.id, { kind: "below", marketHashName: AK, thresholdUsdCents: 100, email: false });
    await db.inventoryValuePoint.create({ data: { steamId: C.steamId, totalUsdCents: 100, itemCount: 1, pricedCount: 1, unpricedCount: 0, nonMarketableCount: 0, source: "import", priceAsOf: new Date() } });
    const ex = await exportUserData(C.id);
    expect(ex.skinIntelligence.portfolio).toHaveLength(1);
    expect(ex.skinIntelligence.lists).toHaveLength(1);
    expect(ex.skinIntelligence.priceAlerts).toHaveLength(1);
    expect(ex.skinIntelligence.inventoryValueHistory).toHaveLength(1);
    await deleteAccount(C.id);
    expect(await db.portfolioHolding.count({ where: { userId: C.id } })).toBe(0);
    expect(await db.skinListItem.count({ where: { userId: C.id } })).toBe(0);
    expect(await db.priceAlert.count({ where: { userId: C.id } })).toBe(0);
    expect(await db.inventoryValuePoint.count({ where: { steamId: C.steamId } })).toBe(0);
    expect((await portfolioView(C.id)).holdings).toHaveLength(0);
  });
});
