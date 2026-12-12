import { isCatalogIcon } from "@/tools/inventory/shared";
import { providerCopy, steamAssetProperties, steamAttachments } from "./inventory-details";
import type { InventorySnapshot, Prisma } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { providerFetch } from "./usage";
import { HttpError } from "./session";
import { getSetting } from "./settings";
import { publicId } from "./crypto";
import { isSteamId64 } from "./steam/ids";
import { fetchSummaries, type SteamSummary } from "./steam/api";
import { PRICE_STALE_MS, priceStatus, pricesFor, type Price } from "./prices";
import { enqueue } from "./jobs/queue";
import type { AuditInput } from "./audit";
import { COUNTRIES, REGIONS, REGION_SLUGS, countriesInRegion, countryName, isRegionSlug, normalizeCountry, regionOf, type RegionSlug } from "@/content/countries";
import { INVENTORY_MESSAGES, type AssetDetails, type InventoryErr, type InventoryErrorState, type InventoryItem, type InventoryOk, type InventoryResult, type TopItem, type TypeBreakdown } from "@/tools/inventory/shared";

const STEAM_API = "https://api.steampowered.com/IEconService/GetInventoryItemsWithDescriptions/v1/";
const COMMUNITY = "https://steamcommunity.com/inventory";
export const SNAPSHOT_TTL_MS = 6 * 3600_000;
const MAX_PAGES = 10;
const MAX_INT = 2_147_483_647;

// ——————————————————————————— Parsing (pure) ———————————————————————————

export type RawAsset = { copy?: AssetDetails; classid: string; instanceid: string; amount: number };
export type RawDescription = { attachments?: Pick<AssetDetails, "stickers" | "charms">; classid: string; instanceid: string; marketHashName: string | null; name: string; type: string; icon: string | null; marketable: boolean; tradable: boolean };
export type InventoryPage = { assets: RawAsset[]; descriptions: RawDescription[]; more: boolean; lastAssetId: string | null; total: number | null };

const str = (v: unknown): string | null => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : null);
const truthy = (v: unknown): boolean => v === true || v === 1 || v === "1" || v === "true";
const idLike = (v: unknown): string | null => { const s = str(v); return s && /^\d{1,24}$/.test(s) ? s : null; };

function typeOf(d: Record<string, unknown>): string {
  if (Array.isArray(d.tags)) {
    for (const t of d.tags) {
      if (!t || typeof t !== "object") continue;
      const tag = t as Record<string, unknown>;
      if (tag.category !== "Type") continue;
      const label = str(tag.localized_tag_name) ?? str(tag.name);
      if (label && label.trim()) return label.trim().slice(0, 40);
    }
  }
  return "Other";
}

/**
 * Reads one page from either source. The official Web API wraps the payload in `response`; the community endpoint
 * does not. Anything unexpected is dropped rather than guessed. Returns null when the body is not an object at all.
 */
export function parseInventoryPage(body: unknown): InventoryPage | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const outer = body as Record<string, unknown>;
  const root = (outer.response && typeof outer.response === "object" && !Array.isArray(outer.response) ? outer.response : outer) as Record<string, unknown>;
  const assets: RawAsset[] = [];
  const properties = steamAssetProperties(root.asset_properties);
  if (Array.isArray(root.assets)) {
    for (const a of root.assets) {
      if (!a || typeof a !== "object") continue;
      const r = a as Record<string, unknown>;
      const classid = idLike(r.classid);
      if (!classid) continue;
      const n = Number(str(r.amount) ?? "1");
      const assetId = idLike(r.assetid);
      assets.push({ ...(assetId ? { copy: { assetId, ...properties.get(assetId) } } : {}), classid, instanceid: idLike(r.instanceid) ?? "0", amount: Number.isInteger(n) && n > 0 ? Math.min(n, 1_000_000) : 1 });
    }
  }
  const descriptions: RawDescription[] = [];
  if (Array.isArray(root.descriptions)) {
    for (const d of root.descriptions) {
      if (!d || typeof d !== "object") continue;
      const r = d as Record<string, unknown>;
      const classid = idLike(r.classid);
      if (!classid) continue;
      const hash = str(r.market_hash_name)?.trim() || null;
      const name = (str(r.name)?.trim() || str(r.market_name)?.trim() || hash || "Unnamed item").slice(0, 200);
      const icon = str(r.icon_url);
      const attachments = steamAttachments(r.descriptions);
      descriptions.push({
        ...(Object.keys(attachments).length ? { attachments } : {}),
        classid, instanceid: idLike(r.instanceid) ?? "0", marketHashName: hash ? hash.slice(0, 300) : null, name, type: typeOf(r),
        icon: icon && /^[A-Za-z0-9_-]{10,400}$/.test(icon) ? icon : null, marketable: truthy(r.marketable), tradable: truthy(r.tradable),
      });
    }
  }
  const total = root.total_inventory_count === undefined || root.total_inventory_count === null ? null : Number(root.total_inventory_count);
  return { assets, descriptions, more: truthy(root.more_items), lastAssetId: idLike(root.last_assetid), total: total !== null && Number.isInteger(total) && total >= 0 ? total : null };
}

export type ItemGroup = { copies?: AssetDetails[]; name: string; marketHashName: string | null; type: string; icon: string | null; marketable: boolean; count: number };

/** Joins assets to their descriptions and groups identical items. An asset without a description is kept and never priced. */
export function groupItems(assets: RawAsset[], descriptions: RawDescription[]): ItemGroup[] {
  const byKey = new Map<string, RawDescription>();
  const byClass = new Map<string, RawDescription>();
  for (const d of descriptions) { byKey.set(`${d.classid}_${d.instanceid}`, d); if (!byClass.has(d.classid)) byClass.set(d.classid, d); }
  const groups = new Map<string, ItemGroup>();
  for (const a of assets) {
    const exact = byKey.get(`${a.classid}_${a.instanceid}`);
    const d = exact ?? byClass.get(a.classid);
    const g: ItemGroup = d
      ? { name: d.name, marketHashName: d.marketHashName, type: d.type, icon: d.icon, marketable: d.marketable, count: 0 }
      : { name: "Item without a description from Steam", marketHashName: null, type: "Other", icon: null, marketable: false, count: 0 };
    const key = `${g.marketHashName ?? `name:${g.name}`}|${g.marketable ? 1 : 0}`;
    const cur = groups.get(key);
    const group = cur ?? g;
    group.count += a.amount;
    if (a.copy || exact?.attachments) (group.copies ??= []).push({ ...exact?.attachments, ...a.copy });
    if (!cur) groups.set(key, group);
  }
  return [...groups.values()];
}

export type Valuation = Pick<InventoryOk, "totalUsdCents" | "itemCount" | "pricedCount" | "unpricedCount" | "nonMarketableCount" | "topItems" | "byType" | "items">;

/**
 * Sums amount × unit price over marketable items that have a price. Items that are not marketable, and marketable
 * items without a price, are counted separately and contribute nothing. All money is integer cents.
 */
export function valueItems(groups: ItemGroup[], prices: Map<string, Price>): Valuation {
  let total = 0, itemCount = 0, pricedCount = 0, unpricedCount = 0, nonMarketableCount = 0;
  const types = new Map<string, TypeBreakdown>();
  const items: InventoryItem[] = groups.map((g) => {
    itemCount += g.count;
    const t = types.get(g.type) ?? { type: g.type, count: 0, usdCents: 0 };
    t.count += g.count;
    types.set(g.type, t);
    const p = g.marketable && g.marketHashName ? prices.get(g.marketHashName) : undefined;
    if (!g.marketable) {
      nonMarketableCount += g.count;
      return { ...g, priceCents: null, totalCents: null, status: "not_marketable", page: null };
    }
    if (!p) {
      unpricedCount += g.count;
      return { ...g, priceCents: null, totalCents: null, status: "unpriced", page: null };
    }
    const line = p.cents * g.count;
    total += line; pricedCount += g.count; t.usdCents += line;
    return { ...g, priceCents: p.cents, totalCents: line, status: "priced", page: p.page };
  });
  items.sort((a, b) => (b.totalCents ?? -1) - (a.totalCents ?? -1) || a.name.localeCompare(b.name));
  const topItems: TopItem[] = items.filter((i) => i.status === "priced").slice(0, 12).map((i) => ({ name: i.name, icon: i.icon, priceCents: i.priceCents!, count: i.count, totalCents: i.totalCents! }));
  const byType = [...types.values()].sort((a, b) => b.usdCents - a.usdCents || b.count - a.count || a.type.localeCompare(b.type));
  return { totalUsdCents: Math.min(total, MAX_INT), itemCount, pricedCount, unpricedCount, nonMarketableCount, topItems, byType, items };
}

// ——————————————————————————— Fetching ———————————————————————————

type Source = "steam_api" | "community" | "steamwebapi";
type Pages =
  | { kind: "items"; assets: RawAsset[]; descriptions: RawDescription[]; truncated: boolean }
  | { kind: "empty" } // the source explicitly reported zero items
  | { kind: "denied" } // 401 / 403
  | { kind: "blank" } // 200 with nothing usable: private, or Steam is not returning it
  | { kind: "error"; rateLimited: boolean };

export type FetchOpts = {
  pageDelayMs?: number;
  /** Background jobs: official Steam Web API only, no community fallback. */
  officialOnly?: boolean;
  /** Retries per request on the official API (default 1). Background jobs pass 0 so a 429 is never repeated. */
  retries?: number;
  /** Called once before every outbound inventory request (request budgeting). */
  onRequest?: () => void;
};

const was429 = (e: unknown) => /HTTP 429/.test(String(((e as Error | undefined)?.cause as Error | undefined)?.message ?? ""));

function pageUrl(source: Source, steamId: string, start: string | null): string {
  if (source === "steam_api") {
    const qs = new URLSearchParams({ key: env.steamApiKey ?? "", steamid: steamId, appid: "730", contextid: "2", get_descriptions: "true", get_asset_properties: "true", language: "english", count: "2000" });
    if (start) qs.set("start_assetid", start);
    return `${STEAM_API}?${qs}`;
  }
  const qs = new URLSearchParams({ l: "english", count: "2000" });
  if (start) qs.set("start_assetid", start);
  return `${env.inventoryRelayUrl ?? COMMUNITY}/${steamId}/730/2?${qs}`;
}

async function fetchPages(source: Source, steamId: string, opts: FetchOpts): Promise<Pages> {
  const pageDelayMs = opts.pageDelayMs ?? 400;
  // Own provider names so inventory trouble never trips the circuit breaker used by profile and ban lookups.
  const provider = source === "steam_api" ? "steam_inventory" : "steam_community";
  const assets: RawAsset[] = [];
  const descriptions = new Map<string, RawDescription>();
  let reportedTotal = 0;
  let start: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    let res: Response;
    opts.onRequest?.();
    try {
      res = await providerFetch(provider, pageUrl(source, steamId, start), { headers: { Accept: "application/json", ...(source === "community" && env.inventoryRelayUrl && env.inventoryRelayKey ? { "X-Relay-Key": env.inventoryRelayKey } : {}) } }, { timeoutMs: 15_000, respectRetryAfter: source === "community", retries: source === "steam_api" ? opts.retries ?? 1 : 0 });
    } catch (e) {
      console.warn(`inventory.fetch ${source} failed: ${String(((e as Error)?.cause as Error | undefined)?.message ?? (e as Error)?.message).slice(0, 160)}`);
      return { kind: "error", rateLimited: was429(e) };
    }
    if (!res.ok) console.warn(`inventory.fetch ${source} HTTP ${res.status} page ${page}`);
    if (res.status === 401 || res.status === 403) return page === 0 ? { kind: "denied" } : { kind: "error", rateLimited: false };
    if (!res.ok) return { kind: "error", rateLimited: res.status === 429 };
    let parsed: InventoryPage | null;
    try { parsed = parseInventoryPage(await res.json()); } catch { parsed = null; }
    if (!parsed) return page === 0 ? { kind: "blank" } : { kind: "error", rateLimited: false };
    if (page === 0 && parsed.assets.length === 0) return parsed.total === 0 ? { kind: "empty" } : { kind: "blank" };
    reportedTotal = Math.max(reportedTotal, parsed.total ?? 0);
    assets.push(...parsed.assets);
    for (const d of parsed.descriptions) descriptions.set(`${d.classid}_${d.instanceid}`, d);
    if (!parsed.more || !parsed.lastAssetId || parsed.lastAssetId === start) return { kind: "items", assets, descriptions: [...descriptions.values()], truncated: parsed.more || assets.length < reportedTotal };
    start = parsed.lastAssetId;
    if (pageDelayMs > 0) await new Promise((r) => setTimeout(r, pageDelayMs));
  }
  return { kind: "items", assets, descriptions: [...descriptions.values()], truncated: true };
}

export type FetchedInventory =
  | { ok: true; source: Source; assets: RawAsset[]; descriptions: RawDescription[]; truncated: boolean }
  | { ok: false; state: Exclude<InventoryErrorState, "no_prices">; rateLimited?: boolean };

/**
 * Official Steam Web API first (needs STEAM_API_KEY), the community endpoint as fallback.
 * An empty, 401 or 403 answer is "private or not returned": never an inventory worth nothing.
 */
/** Maps steamwebapi.com inventory items (one row per asset, already described) to the shapes used by groupItems. */
export function parseSteamWebApiItems(body: unknown): { assets: RawAsset[]; descriptions: RawDescription[] } | null {
  if (!Array.isArray(body)) return null;
  const assets: RawAsset[] = [];
  const descriptions = new Map<string, RawDescription>();
  for (const raw of body) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const classid = idLike(r.classid);
    if (!classid) continue;
    const instanceid = idLike(r.instanceid) ?? "0";
    const count = typeof r.count === "number" && Number.isInteger(r.count) && r.count > 0 ? Math.min(r.count, 100_000) : 1;
    const copy = providerCopy(r);
    assets.push({ classid, instanceid, amount: count, ...(copy ? { copy } : {}) });
    const key = `${classid}_${instanceid}`;
    if (descriptions.has(key)) continue;
    const hash = str(r.markethashname)?.trim() || null;
    const name = (str(r.marketname) ?? hash ?? "Unnamed item").trim().slice(0, 200);
    const icon = (str(r.image) ?? "").match(/\/economy\/image\/([A-Za-z0-9_-]{10,400})/)?.[1] ?? (isCatalogIcon(r.image) ? r.image : null);
    const marketable = r.marketable === undefined ? Number(r.pricelatestsell ?? r.pricelatest) > 0 : truthy(r.marketable);
    const type = (str(r.tag1 ?? r.itemtype) ?? "").trim().slice(0, 40) || typeOf(r);
    descriptions.set(key, { classid, instanceid, marketHashName: hash ? hash.slice(0, 200) : null, name, type, icon, marketable, tradable: truthy(r.tradable) });
  }
  if (body.length && !assets.length) return null;
  return { assets, descriptions: [...descriptions.values()] };
}

/** steamwebapi.com: one request returns the whole public inventory. 403 PRIVATE means private; 429 is their quota. */
async function fetchViaSteamWebApi(steamId: string, opts: FetchOpts): Promise<FetchedInventory> {
  const qs = new URLSearchParams({ key: env.steamWebApiComKey ?? "", steam_id: steamId, game: "cs2", parse: "1", group: "0" });
  opts.onRequest?.();
  let res: Response;
  try {
    res = await providerFetch("steamwebapi", `https://www.steamwebapi.com/steam/api/inventory?${qs}`, { headers: { Accept: "application/json" } }, { timeoutMs: 30_000, retries: 0 });
  } catch (e) {
    if (was429(e)) pauseSteamWebApi(429);
    console.warn(`inventory.fetch steamwebapi failed: ${String(((e as Error)?.cause as Error | undefined)?.message ?? (e as Error)?.message).replace(/key=[^&\s]+/gi, "key=[redacted]").slice(0, 160)}`);
    return { ok: false, state: "steam_error", rateLimited: was429(e) };
  }
  if (res.status === 403) {
    const response = await res.json().catch(() => null);
    return { ok: false, state: response?.error === "PRIVATE" ? "private" : "steam_error" };
  }
  // 402 = the plan's daily quota is used up; treat it like a 429 so background jobs back off.
  if (res.status === 402 || res.status === 429) pauseSteamWebApi(res.status);
  if (!res.ok) { console.warn(`inventory.fetch steamwebapi HTTP ${res.status}`); return { ok: false, state: "steam_error", rateLimited: res.status === 402 || res.status === 429 }; }
  let parsed: ReturnType<typeof parseSteamWebApiItems>;
  try { parsed = parseSteamWebApiItems(await res.json()); } catch { parsed = null; }
  if (!parsed) return { ok: false, state: "steam_error" };
  if (parsed.assets.length === 0) return { ok: false, state: "empty" };
  return { ok: true, source: "steamwebapi", assets: parsed.assets, descriptions: parsed.descriptions, truncated: false };
}

/**
 * When steamwebapi.com says the quota is used up (402) or throttles us (429), stop calling it for a while instead of
 * spending a failed request on every lookup. 402 (plan limit reached) waits a day, so an exhausted plan costs at most one check per day; 429 waits ten minutes.
 */
let steamWebApiPausedUntil = 0;
export function steamWebApiPaused(now = Date.now()): boolean { return now < steamWebApiPausedUntil; }
export function pauseSteamWebApi(status: number, now = Date.now()): void {
  steamWebApiPausedUntil = status === 402 ? now + 24 * 3600_000 : now + 10 * 60_000;
}

export async function fetchInventory(steamId: string, opts: FetchOpts = {}): Promise<FetchedInventory> {
  if (!isSteamId64(steamId)) throw new Error("invalid SteamID64");
  // The paid steamwebapi.com quota is kept for visitors' own lookups: background jobs (officialOnly) never spend it.
  if (env.steamWebApiComKey && !opts.officialOnly && !steamWebApiPaused()) {
    const viaKey = await fetchViaSteamWebApi(steamId, opts);
    // Quota used up or provider down: fall back to Steam directly rather than failing the lookup.
    if (viaKey.ok || viaKey.state !== "steam_error") return viaKey;
  }
  const official: Pages | null = env.steamApiKey ? await fetchPages("steam_api", steamId, opts) : null;
  if (official?.kind === "items") return { ok: true, source: "steam_api", assets: official.assets, descriptions: official.descriptions, truncated: official.truncated };
  if (official?.kind === "empty") return { ok: false, state: "empty" };
  if (opts.officialOnly) {
    if (official?.kind === "blank" || official?.kind === "denied") return { ok: false, state: "private" };
    return { ok: false, state: "steam_error", rateLimited: official?.kind === "error" && official.rateLimited };
  }
  const community = await fetchPages("community", steamId, opts);
  if (community.kind === "items") return { ok: true, source: "community", assets: community.assets, descriptions: community.descriptions, truncated: community.truncated };
  if (community.kind === "empty") return { ok: false, state: "empty" };
  if (community.kind === "denied" || community.kind === "blank") return { ok: false, state: "private" };
  // The community endpoint failed (timeout, 429, 5xx): that says nothing about privacy, so never call it private.
  return { ok: false, state: "steam_error", rateLimited: community.kind === "error" && community.rateLimited };
}

// ——————————————————————————— Valuation with a 6-hour cache ———————————————————————————

const err = (steamId: string, state: InventoryErrorState): InventoryErr => ({ ok: false, steamId, state, message: INVENTORY_MESSAGES[state] });

function fromSnapshot(s: InventorySnapshot, fromCache: boolean): InventoryOk {
  return {
    ok: true, steamId: s.steamId, totalUsdCents: s.totalUsdCents, itemCount: s.itemCount, pricedCount: s.pricedCount, unpricedCount: s.unpricedCount, nonMarketableCount: s.nonMarketableCount,
    topItems: s.topItems as unknown as TopItem[], byType: s.byType as unknown as TypeBreakdown[], items: s.items as unknown as InventoryItem[], truncated: s.truncated,
    fetchedAt: s.fetchedAt.toISOString(), source: s.source === "community" || s.source === "steamwebapi" || s.source === "import" ? s.source : "steam_api", priceAsOf: s.priceAsOf.toISOString(),
    pricesStale: Date.now() - s.priceAsOf.getTime() > PRICE_STALE_MS, fromCache,
  };
}

/** Reprice the last known item list during an outage. Never change its check date or save it as a new reading. */
export async function fallbackEstimate(snapshot: InventorySnapshot, asOf: Date | null): Promise<InventoryOk> {
  const saved = { ...fromSnapshot(snapshot, true), refreshFailed: true };
  if (!asOf || asOf <= snapshot.priceAsOf || !Array.isArray(saved.items)) return saved;
  // Snapshots cap item groups. Recalculating an incomplete stored list would silently lose value.
  if (saved.items.reduce((n, item) => n + item.count, 0) !== saved.itemCount) return saved;
  const prices = await pricesFor(saved.items.flatMap(item => item.marketable && item.marketHashName ? [item.marketHashName] : []));
  const estimate = valueItems(saved.items, prices);
  if (estimate.pricedCount < saved.pricedCount) return saved;
  return { ...saved, ...estimate, priceAsOf: asOf.toISOString(), pricesStale: Date.now() - asOf.getTime() > PRICE_STALE_MS };
}

/**
 * Appends one dated point to the inventory value history. Called for every successful valuation (never for a cached
 * answer, an error or an empty inventory). Owner imports are stored with source "import" and are shown only to the
 * signed-in owner.
 */
export async function recordValuePoint(steamId: string, v: { totalUsdCents: number; itemCount: number; pricedCount: number; unpricedCount: number; nonMarketableCount: number; priceAsOf: Date }, source: string, at = new Date()): Promise<void> {
  await db.inventoryValuePoint.create({ data: { steamId, at, source, totalUsdCents: v.totalUsdCents, itemCount: v.itemCount, pricedCount: v.pricedCount, unpricedCount: v.unpricedCount, nonMarketableCount: v.nonMarketableCount, priceAsOf: v.priceAsOf } });
}

export type ValuePoint = { at: string; totalUsdCents: number; itemCount: number; pricedCount: number; source: string };

/** History for one account, oldest first. `includeImports` only for the signed-in owner of that SteamID. */
export async function valueHistory(steamId: string, opts: { includeImports?: boolean; days?: number } = {}): Promise<ValuePoint[]> {
  if (!isSteamId64(steamId)) return [];
  const rows = await db.inventoryValuePoint.findMany({
    where: { steamId, at: { gte: new Date(Date.now() - (opts.days ?? 400) * 86400_000) }, ...(opts.includeImports ? {} : { source: { not: "import" } }) },
    orderBy: { at: "desc" }, take: 2000,
  });
  return rows.reverse().map((r) => ({ at: r.at.toISOString(), totalUsdCents: r.totalUsdCents, itemCount: r.itemCount, pricedCount: r.pricedCount, source: r.source }));
}

// Request economy: one Steam lookup per account at a time (concurrent visitors share it), and a short pause after
// Steam failed for an account so repeated clicks do not spend more requests on an answer that will not change.
const inflight = new Map<string, Promise<InventoryResult>>();
const recentFailure = new Map<string, { until: number; state: Exclude<InventoryErrorState, "no_prices">; rateLimited?: boolean }>();
const FAILURE_TTL_MS = { steam_error: 2 * 60_000, private: 10 * 60_000, empty: 10 * 60_000 } as const;

/** Test hook: forget the in-memory request de-duplication state. */
export function resetInventoryRequestCache(): void { inflight.clear(); recentFailure.clear(); }

/** `strict`: never fall back to an older snapshot when Steam fails (background jobs need the real outcome). */
export async function valueInventory(steamId: string, opts: FetchOpts & { fresh?: boolean; strict?: boolean } = {}): Promise<InventoryResult> {
  if (!isSteamId64(steamId)) throw new Error("invalid SteamID64");
  const key = `${steamId}|${opts.fresh ? 1 : 0}|${opts.strict ? 1 : 0}|${opts.officialOnly ? 1 : 0}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = valueInventoryOnce(steamId, opts).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function valueInventoryOnce(steamId: string, opts: FetchOpts & { fresh?: boolean; strict?: boolean }): Promise<InventoryResult> {
  const cached = await db.inventorySnapshot.findUnique({ where: { steamId } });
  if (cached && !opts.fresh && Date.now() - cached.fetchedAt.getTime() < SNAPSHOT_TTL_MS) return fromSnapshot(cached, true);
  const ps = await priceStatus();
  if (!ps.asOf || (await db.itemPrice.count()) === 0) return cached && !opts.strict ? fallbackEstimate(cached, null) : err(steamId, "no_prices");
  // Background jobs (strict) always ask Steam; visitors get the recent failure instead of a new request.
  const failed = opts.strict ? undefined : recentFailure.get(steamId);
  if (failed && failed.until > Date.now()) {
    if (failed.state === "steam_error" && cached) return fallbackEstimate(cached, ps.asOf);
    return { ...err(steamId, failed.state), ...(failed.rateLimited ? { rateLimited: true } : {}) };
  }
  const inv = await fetchInventory(steamId, opts);
  if (!inv.ok) {
    recentFailure.set(steamId, { until: Date.now() + FAILURE_TTL_MS[inv.state], state: inv.state, rateLimited: inv.rateLimited });
    if (recentFailure.size > 5000) recentFailure.delete(recentFailure.keys().next().value!);
    // Steam trouble: an older valuation, clearly dated, is better than nothing. Private or empty: the old one is dropped.
    if (inv.state === "steam_error" && cached && !opts.strict) return fallbackEstimate(cached, ps.asOf);
    if (inv.state !== "steam_error" && cached) await db.inventorySnapshot.deleteMany({ where: { steamId } });
    return { ...err(steamId, inv.state), ...(inv.rateLimited ? { rateLimited: true } : {}) };
  }
  return savePublicInventory(steamId, inv, ps.asOf);
}

/** Persist an inventory read directly from Steam by the app or its authenticated operator reader. */
export async function savePublicInventory(steamId: string, inv: Extract<FetchedInventory, { ok: true }>, priceAsOf: Date, fetchedAt = new Date()): Promise<InventoryOk> {
  recentFailure.delete(steamId);
  const groups = groupItems(inv.assets, inv.descriptions);
  const v = valueItems(groups, await pricesFor(groups.filter((g) => g.marketable && g.marketHashName).map((g) => g.marketHashName!)));
  const data = {
    totalUsdCents: v.totalUsdCents, itemCount: v.itemCount, pricedCount: v.pricedCount, unpricedCount: v.unpricedCount, nonMarketableCount: v.nonMarketableCount,
    topItems: v.topItems as unknown as Prisma.InputJsonValue, byType: v.byType as unknown as Prisma.InputJsonValue, items: v.items.slice(0, 3000) as unknown as Prisma.InputJsonValue,
    truncated: inv.truncated, fetchedAt, source: inv.source, priceAsOf,
  };
  // A slow read or an operator retry must not replace a newer snapshot.
  const result = await db.$transaction(async (tx) => {
    const inserted = await tx.inventorySnapshot.createMany({ data: [{ steamId, ...data }], skipDuplicates: true });
    const changed = inserted.count || (await tx.inventorySnapshot.updateMany({ where: { steamId, fetchedAt: { lt: fetchedAt } }, data })).count;
    const saved = await tx.inventorySnapshot.findUniqueOrThrow({ where: { steamId } });
    return { saved, changed };
  });
  if (result.changed) await recordValuePoint(steamId, { ...v, priceAsOf }, inv.source, fetchedAt).catch((e) => console.warn(`inventory.history ${String(e).slice(0, 120)}`));
  return fromSnapshot(result.saved, !result.changed);
}

// ——————————————————————————— Manual import (owner-pasted public inventory JSON) ———————————————————————————

/** Upper bound for a pasted or uploaded inventory JSON (a full 2,000-item page is usually 1–4 MB). */
export const IMPORT_MAX_BYTES = 12 * 1024 * 1024;
export const IMPORT_MAX_PAGES = 5;

export type ImportParse = { ok: true; assets: RawAsset[]; descriptions: RawDescription[]; ownerSteamId: string | null; more: boolean } | { ok: false; error: string };

/**
 * Reads the JSON a user copied from https://steamcommunity.com/inventory/<steamid64>/730/2?l=english&count=2000
 * (one page, or an array of up to five pages). Uses the same parser as the automatic path. Steam's community JSON
 * does not name the owner; when a SteamID is present (a `steamid` field) it is returned so the caller can compare it
 * with the signed-in account.
 */
export function parseImport(raw: string): ImportParse {
  if (raw.length > IMPORT_MAX_BYTES) return { ok: false, error: `That file is too large (limit ${Math.round(IMPORT_MAX_BYTES / 1024 / 1024)} MB).` };
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return { ok: false, error: "That is not valid JSON. Copy the whole page Steam shows, from the first { to the last }." }; }
  const pages = Array.isArray(body) ? body : [body];
  if (!pages.length || pages.length > IMPORT_MAX_PAGES) return { ok: false, error: `Paste one inventory page, or a list of at most ${IMPORT_MAX_PAGES} pages.` };
  const assets: RawAsset[] = [];
  const descriptions = new Map<string, RawDescription>();
  let owner: string | null = null, more = false;
  let reportedTotal = 0;
  for (const page of pages) {
    if (page && typeof page === "object" && !Array.isArray(page)) {
      const o = page as Record<string, unknown>;
      if (o.success === false || o.success === 0) return { ok: false, error: "Steam's answer says the request failed (success: false). Make sure the inventory is public and try again later." };
      for (const k of ["steamid", "steam_id", "steamId"]) {
        const v = str(o[k]);
        if (v && isSteamId64(v)) {
          if (owner && owner !== v) return { ok: false, error: "These pages belong to different Steam accounts." };
          owner = v;
        }
      }
    }
    const p = parseInventoryPage(page);
    if (!p) return { ok: false, error: "This does not look like a Steam inventory page (no assets or descriptions found)." };
    assets.push(...p.assets);
    for (const d of p.descriptions) descriptions.set(`${d.classid}_${d.instanceid}`, d);
    reportedTotal = Math.max(reportedTotal, p.total ?? 0);
    more = p.more;
  }
  if (!assets.length) return { ok: false, error: "The JSON contains no CS2 items. If your inventory is private Steam returns an empty or null answer." };
  return { ok: true, assets, descriptions: [...descriptions.values()], ownerSteamId: owner, more: more || assets.length < reportedTotal };
}

export type ImportResult =
  | { ok: true; valuation: InventoryOk; saved: boolean; reason: string | null; history: ValuePoint[] }
  | { ok: false; status: number; error: string };

/**
 * Values pasted inventory JSON with our cached prices. Saved (as a private history point) only for a signed-in Steam
 * user, and only when the JSON does not name a different SteamID. Never written to the public snapshot cache and never
 * listed on the leaderboard: a pasted file cannot be verified as genuine.
 */
export async function importInventory(raw: string, user: { id: string; steamId: string } | null, requestedSteamId?: string | null): Promise<ImportResult> {
  const parsed = parseImport(raw);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
  const ps = await priceStatus();
  if (!ps.asOf || (await db.itemPrice.count()) === 0) return { ok: false, status: 503, error: INVENTORY_MESSAGES.no_prices };
  const groups = groupItems(parsed.assets, parsed.descriptions);
  const v = valueItems(groups, await pricesFor(groups.filter((g) => g.marketable && g.marketHashName).map((g) => g.marketHashName!)));
  const now = new Date();
  let saved = false, reason: string | null = null;
  if (!user) reason = "Not saved: you are not signed in. Sign in with Steam to keep a private history of your imports.";
  else if (!isSteamId64(user.steamId)) reason = "Not saved: your account is not linked to a Steam account.";
  else if (requestedSteamId && requestedSteamId !== user.steamId) reason = "This lookup is for a different Steam account. Its value is shown here only.";
  else if (parsed.ownerSteamId && parsed.ownerSteamId !== user.steamId) reason = "Not saved: this JSON names a different Steam account than the one you are signed in with. Shown as a one-off valuation only.";
  else { await recordValuePoint(user.steamId, { ...v, priceAsOf: ps.asOf }, "import", now); saved = true; }
  const valuation: InventoryOk = {
    ok: true, steamId: saved ? user!.steamId : parsed.ownerSteamId ?? "", ...v, items: v.items.slice(0, 3000), truncated: parsed.more,
    fetchedAt: now.toISOString(), source: "import", priceAsOf: ps.asOf.toISOString(), pricesStale: ps.stale, fromCache: false,
  };
  return { ok: true, valuation, saved, reason, history: saved ? await valueHistory(user!.steamId, { includeImports: true }) : [] };
}

// ——————————————————————————— Leaderboard: listing, exclusion, removal ———————————————————————————
//
// The board is built from PUBLIC Steam data: an account is listed only while its Steam profile and its CS2 inventory
// are both public and its estimated value is at or above the configured minimum. A SteamID in InventoryExclusion is
// never listed, never crawled and never re-added.

export const BOARD_SIZE = 100;
/** Boards with fewer visible entries are noindex and stay out of the sitemap. */
export const INDEX_MIN_ENTRIES = 10;
export const REMOVAL_SUBJECT_PREFIX = "Leaderboard removal request: ";

export type AdminActor = { id: string; role: string; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void> };
type ListingOutcome = "listed" | "excluded" | "not_public" | "below_minimum" | "unknown";

export async function isExcluded(steamId: string): Promise<boolean> {
  return !!(await db.inventoryExclusion.findUnique({ where: { steamId }, select: { steamId: true } }));
}

async function excludedAmong(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  return new Set((await db.inventoryExclusion.findMany({ where: { steamId: { in: ids } }, select: { steamId: true } })).map((r) => r.steamId));
}

/** Takes an account off the board. Rows hidden by staff are kept (still hidden) so the staff decision is not lost. */
async function dropListing(steamId: string): Promise<void> {
  await db.inventoryLeaderboardEntry.deleteMany({ where: { steamId, hiddenAt: null } });
}

/** Removes every trace we hold for an excluded account: board row, cached valuation, crawl queue row. */
async function purgeAccount(steamId: string): Promise<void> {
  await db.inventoryLeaderboardEntry.deleteMany({ where: { steamId } });
  await db.inventoryValuePoint.deleteMany({ where: { steamId } });
  await db.inventorySnapshot.deleteMany({ where: { steamId } });
  await db.inventoryCrawlQueue.deleteMany({ where: { steamId } });
}

/**
 * Lists, updates or drops one account according to the rules above. `summary === null` means Steam did not answer
 * for the profile, so nothing is known and nothing changes.
 */
export async function applyListing(steamId: string, summary: SteamSummary | null, inv: InventoryResult, opts: { userId?: string } = {}): Promise<ListingOutcome> {
  if (await isExcluded(steamId)) { await purgeAccount(steamId); return "excluded"; }
  if (!summary) return "unknown";
  if (summary.visibility !== 3) { await dropListing(steamId); return "not_public"; }
  if (!inv.ok) {
    if (inv.state === "private" || inv.state === "empty") { await dropListing(steamId); return "not_public"; }
    return "unknown";
  }
  const now = new Date();
  if (inv.refreshFailed) return "unknown";
  if (inv.totalUsdCents < (await getSetting("inventory.min_value_cents"))) {
    await dropListing(steamId);
    await db.inventoryLeaderboardEntry.updateMany({ where: { steamId }, data: { checkedAt: now } });
    return "below_minimum";
  }
  const data = { personaName: summary.personaName.slice(0, 64), avatarUrl: summary.avatar, country: normalizeCountry(summary.countryCode), totalUsdCents: inv.totalUsdCents, itemCount: inv.itemCount, updatedAt: new Date(inv.fetchedAt), checkedAt: now, ...(opts.userId ? { userId: opts.userId } : {}) };
  await db.inventoryLeaderboardEntry.upsert({ where: { steamId }, create: { steamId, ...data, joinedAt: now }, update: data });
  return "listed";
}

/** Queue an account for discovery at depth 0. Excluded accounts and a full queue are skipped. */
export async function enqueueSeed(steamId: string, opts: { seed?: boolean; force?: boolean } = {}): Promise<boolean> {
  if (!isSteamId64(steamId) || (await isExcluded(steamId))) return false;
  const existing = await db.inventoryCrawlQueue.findUnique({ where: { steamId } });
  if (existing) {
    if (opts.force) await db.inventoryCrawlQueue.update({ where: { steamId }, data: { seed: true, depth: 0, status: "PENDING", attempts: 0, nextAttemptAt: null, discoveredFrom: null, updatedAt: new Date() } });
    return !!opts.force;
  }
  if ((await db.inventoryCrawlQueue.count()) >= (await getSetting("inventory.crawl_queue_cap"))) return false;
  await db.inventoryCrawlQueue.createMany({ data: [{ steamId, depth: 0, seed: !!opts.seed }], skipDuplicates: true });
  return true;
}

/** Called after every tool lookup: a public, valued account joins (or leaves) the board and becomes a discovery seed. */
export async function recordLookup(steamId: string, summary: SteamSummary | null, inv: InventoryResult, opts: { userId?: string } = {}): Promise<ListingOutcome> {
  const outcome = await applyListing(steamId, summary, inv, opts);
  if (outcome === "listed" || outcome === "below_minimum") await enqueueSeed(steamId);
  return outcome;
}

async function summaryOf(steamId: string): Promise<SteamSummary | null> {
  if (!env.steamApiKey) return null;
  try { return (await fetchSummaries([steamId]))[0] ?? null; } catch { return null; }
}

export type BoardStatus = { listed: boolean; hidden: boolean; excluded: boolean; excludedBy: "self" | "staff" | null; totalUsdCents: number | null; minUsdCents: number };

export async function leaderboardStatus(steamId: string): Promise<BoardStatus> {
  const [e, x, min] = await Promise.all([db.inventoryLeaderboardEntry.findUnique({ where: { steamId } }), db.inventoryExclusion.findUnique({ where: { steamId } }), getSetting("inventory.min_value_cents")]);
  return { listed: !!e && !e.hiddenAt, hidden: !!e?.hiddenAt, excluded: !!x, excludedBy: x ? (x.source === "self" ? "self" : "staff") : null, totalUsdCents: e?.totalUsdCents ?? null, minUsdCents: min };
}

type SelfUser = { id: string; steamId: string };

/** "Remove my account from the leaderboard": immediate, and permanent until the owner re-enables it. */
export async function removeSelf(user: SelfUser): Promise<BoardStatus> {
  if (!isSteamId64(user.steamId)) throw new HttpError(403, "Only accounts signed in with Steam have a leaderboard entry.", "not_steam");
  await db.inventoryExclusion.upsert({ where: { steamId: user.steamId }, create: { steamId: user.steamId, reason: "Removed by the account owner", source: "self", by: user.id }, update: {} });
  await purgeAccount(user.steamId);
  return leaderboardStatus(user.steamId);
}

/** Lifts the owner's own exclusion and lists the account again if it qualifies. An exclusion set by staff stays. */
export async function restoreSelf(user: SelfUser): Promise<BoardStatus> {
  if (!isSteamId64(user.steamId)) throw new HttpError(403, "Only accounts signed in with Steam have a leaderboard entry.", "not_steam");
  const x = await db.inventoryExclusion.findUnique({ where: { steamId: user.steamId } });
  if (x && x.source !== "self") throw new HttpError(409, "This account was excluded by the site team. Contact support if you want it listed again.", "excluded_by_staff");
  if (x) await db.inventoryExclusion.deleteMany({ where: { steamId: user.steamId, source: "self" } });
  const inv = await valueInventory(user.steamId);
  await recordLookup(user.steamId, await summaryOf(user.steamId), inv, { userId: user.id });
  return leaderboardStatus(user.steamId);
}

/** Public removal request for any account: creates a support ticket for staff. Nothing is removed automatically. */
export async function requestRemoval(steamId: string, note: string, userId?: string | null): Promise<{ reference: string | null; alreadyExcluded: boolean }> {
  if (!isSteamId64(steamId)) throw new HttpError(400, "Enter a valid SteamID64 or Steam profile link.", "validation");
  if (await isExcluded(steamId)) return { reference: null, alreadyExcluded: true };
  const subject = `${REMOVAL_SUBJECT_PREFIX}${steamId}`;
  const open = await db.ticket.findFirst({ where: { subject, status: { not: "CLOSED" } } });
  if (open) return { reference: open.publicId, alreadyExcluded: false };
  const body = `Request to remove Steam account ${steamId} from the inventory leaderboard.\n\nNote from the requester: ${note.trim().slice(0, 1000) || "(none)"}`;
  const t = await db.ticket.create({ data: { publicId: publicId("T", 8), userId: userId ?? null, category: "privacy", subject, messages: { create: { authorId: userId ?? null, body } } } });
  return { reference: t.publicId, alreadyExcluded: false };
}

// ——————————————————————————— Boards ———————————————————————————

export type BoardScope = { kind: "global" } | { kind: "country"; code: string } | { kind: "region"; slug: RegionSlug };
export type BoardRow = { rank: number; steamId: string; personaName: string; avatarUrl: string | null; country: string | null; countryName: string; totalUsdCents: number; itemCount: number; updatedAt: string };

function scopeWhere(scope: BoardScope): Prisma.InventoryLeaderboardEntryWhereInput {
  const visible = { hiddenAt: null };
  if (scope.kind === "country") return { ...visible, country: scope.code };
  if (scope.kind === "region") return { ...visible, country: { in: countriesInRegion(scope.slug) } };
  return visible;
}

export async function getBoard(scope: BoardScope, limit = BOARD_SIZE): Promise<{ rows: BoardRow[]; total: number }> {
  const where = scopeWhere(scope);
  const [entries, total] = await Promise.all([
    db.inventoryLeaderboardEntry.findMany({ where, orderBy: [{ totalUsdCents: "desc" }, { joinedAt: "asc" }, { id: "asc" }], take: limit }),
    db.inventoryLeaderboardEntry.count({ where }),
  ]);
  return { total, rows: entries.map((e, i) => ({ rank: i + 1, steamId: e.steamId, personaName: e.personaName, avatarUrl: e.avatarUrl, country: e.country, countryName: countryName(e.country), totalUsdCents: e.totalUsdCents, itemCount: e.itemCount, updatedAt: e.updatedAt.toISOString() })) };
}

export type BoardIndex = { total: number; unknown: number; countries: { code: string; name: string; count: number }[]; regions: { slug: RegionSlug; name: string; count: number }[] };

/** Countries and regions that currently have at least one visible entry, with real counts. */
export async function boardIndex(): Promise<BoardIndex> {
  const groups = await db.inventoryLeaderboardEntry.groupBy({ by: ["country"], where: { hiddenAt: null }, _count: { _all: true } });
  const regionCount = new Map<RegionSlug, number>();
  const countries: BoardIndex["countries"] = [];
  let total = 0, unknown = 0;
  for (const g of groups) {
    const n = g._count._all;
    total += n;
    const code = normalizeCountry(g.country);
    if (!code) { unknown += n; continue; }
    countries.push({ code, name: COUNTRIES[code][0], count: n });
    const r = regionOf(code)!;
    regionCount.set(r, (regionCount.get(r) ?? 0) + n);
  }
  countries.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { total, unknown, countries, regions: REGION_SLUGS.filter((s) => regionCount.has(s)).map((s) => ({ slug: s, name: REGIONS[s], count: regionCount.get(s)! })) };
}

/**
 * Resolves a /inventory-leaderboard/[code] segment. Only a lowercase ISO country code or region slug that currently
 * has at least one visible entry resolves; everything else is a 404.
 */
export async function resolveBoard(code: string): Promise<{ scope: BoardScope; name: string; count: number } | null> {
  if (typeof code !== "string" || code !== code.toLowerCase()) return null;
  let scope: BoardScope, name: string;
  if (isRegionSlug(code)) { scope = { kind: "region", slug: code }; name = REGIONS[code]; }
  else {
    const c = /^[a-z]{2}$/.test(code) ? normalizeCountry(code) : null;
    if (!c) return null;
    scope = { kind: "country", code: c }; name = COUNTRIES[c][0];
  }
  const count = await db.inventoryLeaderboardEntry.count({ where: scopeWhere(scope) });
  return count > 0 ? { scope, name, count } : null;
}

/** Leaderboard paths that are indexable right now (at least INDEX_MIN_ENTRIES visible entries). */
export async function indexableBoardPaths(): Promise<string[]> {
  const idx = await boardIndex();
  const out: string[] = [];
  if (idx.total >= INDEX_MIN_ENTRIES) out.push("/inventory-leaderboard");
  for (const r of idx.regions) if (r.count >= INDEX_MIN_ENTRIES) out.push(`/inventory-leaderboard/${r.slug}`);
  for (const c of idx.countries) if (c.count >= INDEX_MIN_ENTRIES) out.push(`/inventory-leaderboard/${c.code.toLowerCase()}`);
  return out;
}

// ——————————————————————————— Rate budget shared by discovery and refresh ———————————————————————————

const STATE_KEY = "inventory.crawl.state";
const FRIENDS_API = "https://api.steampowered.com/ISteamUser/GetFriendList/v1/";
const BACKOFF_BASE_MS = 15 * 60_000;
const BACKOFF_MAX_MS = 24 * 3600_000;

export type CrawlState = { day: string; requests: number; valued: number; privateSkipped: number; backoffStep: number; nextAllowedAt: string | null; last429At: string | null; lastRunAt: string | null };

export async function loadCrawlState(now = new Date()): Promise<CrawlState> {
  const row = await db.setting.findUnique({ where: { key: STATE_KEY } });
  const v = (row?.value ?? {}) as Partial<CrawlState>;
  const day = now.toISOString().slice(0, 10);
  const sameDay = v.day === day;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const d = (x: unknown) => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : null);
  return { day, requests: sameDay ? n(v.requests) : 0, valued: sameDay ? n(v.valued) : 0, privateSkipped: sameDay ? n(v.privateSkipped) : 0, backoffStep: Math.min(n(v.backoffStep), 12), nextAllowedAt: d(v.nextAllowedAt), last429At: d(v.last429At), lastRunAt: d(v.lastRunAt) };
}

async function saveCrawlState(st: CrawlState): Promise<void> {
  await db.setting.upsert({ where: { key: STATE_KEY }, create: { key: STATE_KEY, value: st }, update: { value: st } });
}

export async function crawlLimits() {
  const [maxDepth, perRun, delayMs, dailyCap, queueCap, minValueCents] = await Promise.all([
    getSetting("inventory.crawl_max_depth"), getSetting("inventory.crawl_per_run"), getSetting("inventory.crawl_delay_ms"), getSetting("inventory.crawl_daily_cap"), getSetting("inventory.crawl_queue_cap"), getSetting("inventory.min_value_cents"),
  ]);
  // The inventory provider's plan allows only a few requests per minute: pace background work well below it so
  // that visitors' own lookups still get through.
  if (env.steamWebApiComKey) return { maxDepth, perRun: Math.min(perRun, 8), delayMs: Math.max(delayMs, 45_000), dailyCap, queueCap, minValueCents };
  return { maxDepth, perRun, delayMs, dailyCap, queueCap, minValueCents };
}

/** First 429: stop, and wait 15 min, then 30 min, 1 h … up to 24 h on repeated 429s. Reset by the next successful answer. */
function on429(st: CrawlState, now = Date.now()): void {
  st.backoffStep = Math.min(st.backoffStep + 1, 12);
  st.nextAllowedAt = new Date(now + Math.min(BACKOFF_BASE_MS * 2 ** (st.backoffStep - 1), BACKOFF_MAX_MS)).toISOString();
  st.last429At = new Date(now).toISOString();
}

type RunGate = { ok: true; st: CrawlState; L: Awaited<ReturnType<typeof crawlLimits>> } | { ok: false; reason: string; until?: string };

async function openRun(): Promise<RunGate> {
  if (!env.steamApiKey) return { ok: false, reason: "no STEAM_API_KEY" };
  const [L, st] = await Promise.all([crawlLimits(), loadCrawlState()]);
  if (st.nextAllowedAt && Date.parse(st.nextAllowedAt) > Date.now()) return { ok: false, reason: "backing off after a 429 from Steam", until: st.nextAllowedAt };
  if (st.requests >= L.dailyCap) return { ok: false, reason: "daily Steam request cap reached" };
  if ((await db.itemPrice.count()) === 0) return { ok: false, reason: "no price data yet" };
  return { ok: true, st, L };
}

/** One GetPlayerSummaries call per 100 ids. Null when Steam did not answer (then nothing is changed). */
async function summariesFor(ids: string[], st: CrawlState): Promise<Map<string, SteamSummary> | null> {
  const out = new Map<string, SteamSummary>();
  try {
    for (let i = 0; i < ids.length; i += 100) { st.requests++; for (const s of await fetchSummaries(ids.slice(i, i + 100))) out.set(s.steamId, s); }
    return out;
  } catch { return null; }
}

type Friends = { kind: "ok"; ids: string[] } | { kind: "private" } | { kind: "rate_limited" } | { kind: "error" };

/** Public friend list of one account. A private list answers 401 and is simply skipped. Relationships are never stored. */
async function fetchFriendIds(steamId: string): Promise<Friends> {
  let res: Response;
  try {
    res = await providerFetch("steam_friends", `${FRIENDS_API}?${new URLSearchParams({ key: env.steamApiKey ?? "", steamid: steamId, relationship: "friend" })}`, { headers: { Accept: "application/json" } }, { timeoutMs: 10_000, retries: 0 });
  } catch (e) {
    return was429(e) ? { kind: "rate_limited" } : { kind: "error" };
  }
  if (res.status === 401 || res.status === 403) return { kind: "private" };
  if (!res.ok) return { kind: "error" };
  try {
    const j = (await res.json()) as { friendslist?: { friends?: { steamid?: unknown }[] } };
    const list = Array.isArray(j?.friendslist?.friends) ? j.friendslist.friends : [];
    return { kind: "ok", ids: [...new Set(list.map((f) => (typeof f?.steamid === "string" ? f.steamid : "")).filter(isSteamId64))] };
  } catch { return { kind: "error" }; }
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

// ——————————————————————————— Job: inventory.discover ———————————————————————————

/**
 * Snowball discovery from seed accounts over PUBLIC friend lists, strictly rate-limited:
 * sequential, a pause after every account, a per-run cap, a daily request cap, a depth cap, a queue cap, and a full
 * stop with exponential backoff on the first 429. The queue lives in the database, so a run resumes where the last
 * one stopped. With no seed accounts it does nothing.
 */
export async function discoverInventories(opts: { delayMs?: number } = {}): Promise<Record<string, unknown>> {
  for (const id of env.inventorySeeds) await enqueueSeed(id, { seed: true });
  const gate = await openRun();
  if (!gate.ok) return { skipped: gate.reason, ...(gate.until ? { until: gate.until } : {}) };
  const { st, L } = gate;
  const delayMs = opts.delayMs ?? L.delayMs;
  const rows = await db.inventoryCrawlQueue.findMany({
    where: { status: "PENDING", depth: { lte: L.maxDepth }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
    orderBy: [{ depth: "asc" }, { createdAt: "asc" }, { steamId: "asc" }], take: L.perRun,
  });
  if (!rows.length) return { skipped: (await db.inventoryCrawlQueue.count()) === 0 ? "no seed accounts" : "nothing due in the queue" };
  const out = { processed: 0, valued: 0, listed: 0, private: 0, errors: 0, queued: 0, requests: 0, stopped: "" };
  const before = st.requests;
  try {
    const excluded = await excludedAmong(rows.map((r) => r.steamId));
    const summaries = await summariesFor(rows.filter((r) => !excluded.has(r.steamId)).map((r) => r.steamId), st);
    if (!summaries) { out.stopped = "Steam did not return profiles"; return out; }
    for (const row of rows) {
      if (excluded.has(row.steamId) || (await isExcluded(row.steamId))) { await purgeAccount(row.steamId); continue; }
      if (st.requests >= L.dailyCap) { out.stopped = "daily Steam request cap reached"; break; }
      out.processed++;
      const done = (status: string, extra: { attempts?: number; nextAttemptAt?: Date | null } = {}) =>
        db.inventoryCrawlQueue.updateMany({ where: { steamId: row.steamId }, data: { status, discoveredFrom: null, updatedAt: new Date(), ...extra } });
      const s = summaries.get(row.steamId) ?? null;
      if (!s || s.visibility !== 3) {
        // Private or missing profile: no inventory request and no friend-list request is made at all.
        await dropListing(row.steamId);
        await done("PRIVATE");
        st.privateSkipped++; out.private++;
        continue;
      }
      const inv = await valueInventory(row.steamId, { officialOnly: true, retries: 0, strict: true, pageDelayMs: delayMs, onRequest: () => { st.requests++; } });
      if (!inv.ok && inv.rateLimited) {
        on429(st);
        await db.inventoryCrawlQueue.updateMany({ where: { steamId: row.steamId }, data: { nextAttemptAt: new Date(st.nextAllowedAt!), updatedAt: new Date() } });
        out.stopped = "429 from Steam"; break;
      }
      let expand = false;
      if (inv.ok) {
        st.backoffStep = 0;
        if (!inv.fromCache) { st.valued++; out.valued++; }
        if ((await applyListing(row.steamId, s, inv)) === "listed") out.listed++;
        await done("DONE");
        expand = true;
      } else if (inv.state === "private" || inv.state === "empty") {
        st.backoffStep = 0;
        await dropListing(row.steamId);
        await done("PRIVATE");
        st.privateSkipped++; out.private++;
        expand = true;
      } else if (inv.state === "no_prices") {
        out.stopped = "no price data"; break;
      } else {
        const attempts = row.attempts + 1;
        await db.inventoryCrawlQueue.updateMany({ where: { steamId: row.steamId }, data: { attempts, status: attempts >= 3 ? "ERROR" : "PENDING", nextAttemptAt: new Date(Date.now() + attempts * 3600_000), updatedAt: new Date(), ...(attempts >= 3 ? { discoveredFrom: null } : {}) } });
        out.errors++;
      }
      if (expand && row.depth < L.maxDepth && st.requests < L.dailyCap) {
        const size = await db.inventoryCrawlQueue.count();
        if (size < L.queueCap) {
          await sleep(delayMs);
          st.requests++;
          const f = await fetchFriendIds(row.steamId);
          if (f.kind === "rate_limited") { on429(st); out.stopped = "429 from Steam"; break; }
          if (f.kind === "ok" && f.ids.length) {
            const skip = await excludedAmong(f.ids);
            const fresh = f.ids.filter((id) => !skip.has(id)).slice(0, L.queueCap - size);
            const r = await db.inventoryCrawlQueue.createMany({ data: fresh.map((id) => ({ steamId: id, depth: row.depth + 1, discoveredFrom: row.steamId })), skipDuplicates: true });
            out.queued += r.count;
          }
        }
      }
      await sleep(delayMs);
    }
    return out;
  } finally {
    out.requests = st.requests - before;
    st.lastRunAt = new Date().toISOString();
    await saveCrawlState(st);
  }
}

// ——————————————————————————— Job: inventory.leaderboard_refresh ———————————————————————————

/**
 * Rolling refresh of listed accounts, oldest check first, under the same budget and backoff as discovery.
 * Accounts that went private, fell below the minimum or were excluded leave the board.
 */
export async function refreshLeaderboard(opts: { delayMs?: number; maxAgeMs?: number } = {}): Promise<Record<string, unknown>> {
  const gate = await openRun();
  if (!gate.ok) return { skipped: gate.reason, ...(gate.until ? { until: gate.until } : {}) };
  const { st, L } = gate;
  const delayMs = opts.delayMs ?? L.delayMs;
  const cutoff = new Date(Date.now() - (opts.maxAgeMs ?? 24 * 3600_000));
  const due = await db.inventoryLeaderboardEntry.findMany({ where: { OR: [{ checkedAt: null }, { checkedAt: { lt: cutoff } }] }, orderBy: [{ checkedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }], take: L.perRun });
  if (!due.length) return { skipped: "nothing due" };
  const out = { checked: 0, updated: 0, removed: 0, skipped: 0, requests: 0, stopped: "" };
  const before = st.requests;
  try {
    const excluded = await excludedAmong(due.map((e) => e.steamId));
    for (const e of due) if (excluded.has(e.steamId)) { await purgeAccount(e.steamId); out.removed++; }
    const live = due.filter((e) => !excluded.has(e.steamId));
    const summaries = await summariesFor(live.map((e) => e.steamId), st);
    if (!summaries) { out.stopped = "Steam did not return profiles"; return out; }
    let failures = 0;
    for (const e of live) {
      if (st.requests >= L.dailyCap) { out.stopped = "daily Steam request cap reached"; break; }
      out.checked++;
      const s = summaries.get(e.steamId) ?? null;
      const touch = () => db.inventoryLeaderboardEntry.updateMany({ where: { id: e.id }, data: { checkedAt: new Date() } });
      if (!s || s.visibility !== 3) { await dropListing(e.steamId); await touch(); out.removed++; continue; }
      const inv = await valueInventory(e.steamId, { fresh: true, officialOnly: true, retries: 0, strict: true, pageDelayMs: delayMs, onRequest: () => { st.requests++; } });
      if (!inv.ok && inv.rateLimited) { on429(st); out.stopped = "429 from Steam"; break; }
      const outcome = await applyListing(e.steamId, s, inv);
      if (outcome === "listed") { st.backoffStep = 0; failures = 0; if (inv.ok) st.valued++; out.updated++; }
      else if (outcome === "unknown") { await touch(); out.skipped++; if (++failures >= 5) { out.stopped = "repeated Steam errors"; break; } }
      else { st.backoffStep = 0; await touch(); out.removed++; }
      await sleep(delayMs);
    }
    return out;
  } finally {
    out.requests = st.requests - before;
    st.lastRunAt = new Date().toISOString();
    await saveCrawlState(st);
  }
}

// ——————————————————————————— Admin ———————————————————————————

const reasonOf = (reason: string | null | undefined): string => {
  const why = (reason ?? "").trim().slice(0, 300);
  if (why.length < 5) throw new HttpError(400, "A reason of at least 5 characters is required for this action.", "reason_required");
  return why;
};

export async function inventoryAdminStats() {
  const [entries, hidden, snapshots, pricedItems, ps, queue, seeds, exclusions, state, limits] = await Promise.all([
    db.inventoryLeaderboardEntry.count({ where: { hiddenAt: null } }),
    db.inventoryLeaderboardEntry.count({ where: { hiddenAt: { not: null } } }),
    db.inventorySnapshot.count(),
    db.itemPrice.count(),
    priceStatus(),
    db.inventoryCrawlQueue.groupBy({ by: ["status"], _count: { _all: true } }),
    db.inventoryCrawlQueue.count({ where: { seed: true } }),
    db.inventoryExclusion.count(),
    loadCrawlState(),
    crawlLimits(),
  ]);
  const q = (s: string) => queue.find((g) => g.status === s)?._count._all ?? 0;
  return {
    entries, hidden, snapshots, pricedItems, priceAsOf: ps.asOf, pricesStale: ps.stale, seeds, exclusions, state, limits,
    queue: { pending: q("PENDING"), done: q("DONE"), private: q("PRIVATE"), error: q("ERROR"), total: queue.reduce((n, g) => n + g._count._all, 0) },
  };
}

/** Staff hide / unhide of one row. Hidden rows stay hidden through refreshes until staff unhide them. */
export async function setEntryHidden(actor: AdminActor, id: string, hidden: boolean, reason: string): Promise<{ id: string; hidden: boolean }> {
  const why = reasonOf(reason);
  const e = await db.inventoryLeaderboardEntry.findUnique({ where: { id } });
  if (!e) throw new HttpError(404, "Leaderboard entry not found.", "not_found");
  if (hidden === !!e.hiddenAt) throw new HttpError(409, hidden ? "This entry is already hidden." : "This entry is not hidden.", "already");
  await db.inventoryLeaderboardEntry.update({ where: { id }, data: hidden ? { hiddenAt: new Date(), hiddenReason: why } : { hiddenAt: null, hiddenReason: null } });
  await actor.log({ action: hidden ? "inventory.entry_hide" : "inventory.entry_unhide", subjectType: "InventoryLeaderboardEntry", subjectId: id, before: { hiddenAt: e.hiddenAt, hiddenReason: e.hiddenReason }, after: { hidden, steamId: e.steamId }, reason: why });
  return { id, hidden };
}

/** Excludes an account for good: off the board, out of the queue, never re-added. Closes its open removal tickets. */
export async function excludeAccount(actor: AdminActor, steamId: string, reason: string): Promise<{ steamId: string; ticketsClosed: number }> {
  const why = reasonOf(reason);
  if (!isSteamId64(steamId)) throw new HttpError(400, "That is not a valid SteamID64.", "validation");
  const before = await db.inventoryExclusion.findUnique({ where: { steamId } });
  await db.inventoryExclusion.upsert({ where: { steamId }, create: { steamId, reason: why, source: "staff", by: actor.id }, update: { reason: why, source: "staff", by: actor.id } });
  await purgeAccount(steamId);
  const closed = await db.ticket.updateMany({ where: { subject: `${REMOVAL_SUBJECT_PREFIX}${steamId}`, status: { not: "CLOSED" } }, data: { status: "CLOSED" } });
  await actor.log({ action: "inventory.exclude", subjectType: "InventoryExclusion", subjectId: steamId, before: before ? { source: before.source } : null, after: { source: "staff", ticketsClosed: closed.count }, reason: why });
  return { steamId, ticketsClosed: closed.count };
}

export async function unexcludeAccount(actor: AdminActor, steamId: string, reason: string): Promise<{ steamId: string }> {
  const why = reasonOf(reason);
  const x = await db.inventoryExclusion.findUnique({ where: { steamId } });
  if (!x) throw new HttpError(404, "This account is not excluded.", "not_found");
  if (x.source === "self") throw new HttpError(409, "The account owner removed this account themselves. Only the owner can re-enable it.", "self_excluded");
  await db.inventoryExclusion.deleteMany({ where: { steamId } });
  await actor.log({ action: "inventory.unexclude", subjectType: "InventoryExclusion", subjectId: steamId, before: { source: x.source, reason: x.reason }, after: null, reason: why });
  return { steamId };
}

/** Accepts SteamID64s or steamcommunity.com/profiles/<id> links separated by whitespace or commas. Nothing else is fetched. */
export function parseSeedInput(raw: string): { valid: string[]; invalid: string[] } {
  const valid = new Set<string>(), invalid: string[] = [];
  for (const tok of (raw ?? "").split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean).slice(0, 500)) {
    const m = /^(?:https?:\/\/steamcommunity\.com\/profiles\/)?(\d{17})\/?$/.exec(tok);
    if (m && isSteamId64(m[1])) valid.add(m[1]); else invalid.push(tok.slice(0, 60));
  }
  return { valid: [...valid], invalid };
}

export async function addSeeds(actor: AdminActor, raw: string): Promise<{ added: number; skipped: number; invalid: string[] }> {
  const { valid, invalid } = parseSeedInput(raw);
  if (!valid.length) throw new HttpError(400, invalid.length ? `No valid SteamID64 found. Rejected: ${invalid.slice(0, 5).join(", ")}` : "Enter at least one SteamID64.", "validation");
  let added = 0;
  for (const id of valid) if (await enqueueSeed(id, { seed: true, force: true })) added++;
  await actor.log({ action: "inventory.seeds_add", subjectType: "InventoryCrawlQueue", after: { added, skipped: valid.length - added, invalid: invalid.length, steamIds: valid.slice(0, 50) } });
  return { added, skipped: valid.length - added, invalid };
}

export const INVENTORY_JOBS = { prices: "prices.refresh", leaderboard: "inventory.leaderboard_refresh", discover: "inventory.discover" } as const;

/** Queues one of the inventory jobs now (at most once per minute each). */
export async function queueInventoryJob(actor: AdminActor, which: keyof typeof INVENTORY_JOBS): Promise<{ type: string; queued: boolean }> {
  const type = INVENTORY_JOBS[which];
  const job = await enqueue(type, {}, { idempotencyKey: `manual:${type}:${Math.floor(Date.now() / 60_000)}` });
  await actor.log({ action: "inventory.job_queue", subjectType: "Job", subjectId: type, after: { queued: !!job, jobId: job?.id ?? null } });
  return { type, queued: !!job };
}
