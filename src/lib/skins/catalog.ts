import { neighbours } from "@/lib/neighbours";
/**
 * Skin and sticker reference catalogue. Source: the vendored ByMykel/CSGO-API snapshot (MIT; generated from CS2 game
 * files), imported into SkinCatalogItem by the `catalog.import` job with a dataset version. No network access at run
 * time: refresh the vendored files with scripts/refresh-ByMykel.ts.
 *
 * Page rules (programmatic SEO done right):
 * - A page exists only when there is something to show: an image or a current price. Otherwise 404.
 * - Indexed skins have an image and either a current price or both a collection/case and a float range.
 * - Indexed stickers have an image and a current price. Every other page is noindex and stays out of the sitemaps.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import type { Prisma, SkinCatalogItem } from "@prisma/client";
import { db } from "../db";
import { decodeImage, WEARS, type SkinDataset, type StickerDataset } from "@/tools/research/shared";

export type CatalogKind = "skin" | "sticker";
const DATA_DIR = path.join(process.cwd(), "src/tools/research/data");
const VERSION_KEY = "catalog.version";

export function slugify(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[★™]/g, " ").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "item";
}

const WEAR_SUFFIX = new RegExp(` \\((${WEARS.join("|")})\\)$`);

/** "★ StatTrak™ Karambit | Doppler (Factory New)" → "★ Karambit | Doppler". Used to match prices to catalogue entries. */
export function baseOf(marketHashName: string): string {
  return marketHashName.replace(WEAR_SUFFIX, "").replace(/^(★ )?StatTrak™ /, "$1").replace(/^Souvenir /, "");
}

export type Variant = { name: string; wear: string | null; quality: "Normal" | "StatTrak™" | "Souvenir" };

/** Every market name a skin can trade under, from its wear list and StatTrak/Souvenir flags. */
export function skinVariants(i: Pick<SkinCatalogItem, "marketBase" | "wears" | "stattrak" | "souvenir">): Variant[] {
  const wears: (string | null)[] = i.wears.length ? i.wears : [null];
  const knife = i.marketBase.startsWith("★ ");
  const rest = knife ? i.marketBase.slice(2) : i.marketBase;
  const qualities: [Variant["quality"], string][] = [["Normal", i.marketBase]];
  if (i.stattrak) qualities.push(["StatTrak™", knife ? `★ StatTrak™ ${rest}` : `StatTrak™ ${rest}`]);
  if (i.souvenir) qualities.push(["Souvenir", `Souvenir ${i.marketBase}`]);
  const out: Variant[] = [];
  for (const [quality, base] of qualities) for (const w of wears) out.push({ name: w ? `${base} (${w})` : base, wear: w, quality });
  return out;
}

/* ──────────────────────────── Import (vendored snapshot → table) ──────────────────────────── */

type Row = Prisma.SkinCatalogItemCreateManyInput;

/** Pure transform of the two vendored datasets into table rows with unique slugs. */
export function catalogRows(skins: SkinDataset, stickers: StickerDataset, version: string): Row[] {
  const rows: Row[] = [];
  const used = { skin: new Set<string>(), sticker: new Set<string>() };
  const unique = (kind: CatalogKind, base: string, salt: string | number) => {
    let s = base;
    if (used[kind].has(s)) s = `${base}-${slugify(String(salt))}`;
    for (let n = 2; used[kind].has(s); n++) s = `${base}-${n}`;
    used[kind].add(s);
    return s;
  };
  // On a slug clash the entry with an image keeps the clean slug.
  const ordered = [...skins.rows].sort((a, b) => Number(!a.img) - Number(!b.img) || a.n.localeCompare(b.n));
  for (const r of ordered) {
    const rar = skins.rarities[r.r];
    rows.push({
      slug: unique("skin", slugify(r.n), r.pi ?? r.w), kind: "skin", name: r.n, marketBase: r.n, weapon: r.w || null, finish: r.f || null, category: r.c || null,
      rarity: rar?.name ?? null, rarityColor: rar?.color ?? null, minFloat: r.lo, maxFloat: r.hi, stattrak: r.st === 1, souvenir: r.sv === 1,
      wears: WEARS.filter((_, i) => r.wr & (1 << i)), collections: r.col.map((i) => skins.sources[i]), crates: r.cr.map((i) => skins.sources[i]),
      phases: r.ph, image: decodeImage(r.img), paintIndex: r.pi, datasetVersion: version,
    });
  }
  for (const [def, name, r, t, tour, eff, src, img] of stickers.rows) {
    const rar = stickers.rarities[r];
    const full = `Sticker | ${name}`;
    rows.push({
      slug: `sticker:${unique("sticker", slugify(name), def)}`, kind: "sticker", name: full, marketBase: full, rarity: rar?.name ?? null, rarityColor: rar?.color ?? null,
      stickerType: stickers.types[t] ?? null, tournament: tour >= 0 ? stickers.tournaments[tour] : null, effect: stickers.effects[eff] ?? null,
      crates: src >= 0 ? [stickers.sources[src]] : [], image: decodeImage(img), defIndex: def, datasetVersion: version,
    });
  }
  return rows;
}

async function readGz<T>(file: string): Promise<T> {
  return JSON.parse((await promisify(gunzip)(await readFile(path.join(DATA_DIR, file)))).toString("utf8")) as T;
}

export const datasetVersion = (skins: SkinDataset, stickers: StickerDataset) => `${skins.source.commit.slice(0, 12)}:${skins.source.fetchedAt}:${skins.rows.length}:${stickers.source.commit.slice(0, 12)}:${stickers.rows.length}`;

/**
 * Replaces the catalogue with the vendored snapshot when its version differs from the stored one. Atomic: readers
 * see either the old or the new catalogue. Refuses a snapshot that would shrink the catalogue below 90%.
 */
export async function importCatalog(opts: { force?: boolean; data?: { skins: SkinDataset; stickers: StickerDataset } } = {}): Promise<{ skipped: string } | { version: string; skins: number; stickers: number }> {
  const skins = opts.data?.skins ?? (await readGz<SkinDataset>("skins.json.gz"));
  const stickers = opts.data?.stickers ?? (await readGz<StickerDataset>("stickers.json.gz"));
  const version = datasetVersion(skins, stickers);
  const current = await db.setting.findUnique({ where: { key: VERSION_KEY } });
  if (!opts.force && (current?.value as { version?: string } | undefined)?.version === version) return { skipped: `catalogue already at ${version}` };
  const rows = catalogRows(skins, stickers, version);
  const existing = await db.skinCatalogItem.count();
  if (existing > 0 && rows.length < existing * 0.9) throw new Error(`Refusing to shrink the catalogue from ${existing} to ${rows.length} items`);
  await db.$transaction(async (tx) => {
    await tx.skinCatalogItem.deleteMany({});
    for (let i = 0; i < rows.length; i += 2000) await tx.skinCatalogItem.createMany({ data: rows.slice(i, i + 2000) });
    const value = { version, at: new Date().toISOString(), skins: skins.rows.length, stickers: stickers.rows.length, commit: skins.source.commit };
    await tx.setting.upsert({ where: { key: VERSION_KEY }, create: { key: VERSION_KEY, value }, update: { value } });
  }, { timeout: 120_000, maxWait: 10_000 });
  return { version, skins: skins.rows.length, stickers: stickers.rows.length };
}

export async function catalogVersion(): Promise<{ version: string; at: string; commit: string } | null> {
  const row = await db.setting.findUnique({ where: { key: VERSION_KEY } });
  const v = row?.value as { version?: string; at?: string; commit?: string } | undefined;
  return v?.version ? { version: v.version, at: v.at ?? "", commit: v.commit ?? "" } : null;
}

/* ─────────────────────────────── Page rules ─────────────────────────────── */

type RuleItem = Pick<SkinCatalogItem, "kind" | "image" | "collections" | "crates" | "minFloat" | "maxFloat">;

export function pageExists(i: RuleItem, priced: boolean): boolean {
  return !!i.image || priced;
}

/**
 * Sticker detail pages stay available to visitors but are kept out of search indexes and the sitemap. They are short
 * catalogue entries (about 190 words: name, rarity, capsule, price), and in Search Console the ~10,700 of them earned
 * one impression in total. On a young domain that many template pages mostly spend crawl budget and can lower how the
 * site as a whole is judged. Turn this back on once sticker pages carry more unique content.
 */
export const INDEX_STICKER_DETAILS = false;

export function isIndexable(i: RuleItem, priced: boolean): boolean {
  if (!i.image) return false;
  if (i.kind === "sticker") return INDEX_STICKER_DETAILS && priced;
  return priced || ((i.collections.length > 0 || i.crates.length > 0) && i.minFloat !== null && i.maxFloat !== null);
}

/** Bases (see baseOf) of every item that currently has a cached price. */
async function pricedBases(): Promise<Set<string>> {
  const rows = await db.itemPrice.findMany({ where: { OR: [{ suggestedUsdCents: { not: null } }, { minUsdCents: { not: null } }] }, select: { marketHashName: true } });
  return new Set(rows.map((r) => baseOf(r.marketHashName)));
}

type CatalogueRow = { slug: string; name: string };
let relatedItems = new Map<string, CatalogueRow[]>();
let loading: ReturnType<typeof loadIndex> | undefined;
export async function nearbyItems(item: SkinCatalogItem) {
  await indexableCatalog();
  return neighbours(relatedItems.get(item.slug) ?? [], (row) => row.slug === item.slug, 4);
}

let indexCache: { at: number; data: Record<CatalogKind, { slug: string; lastmod: string; revision: string }[]> } | null = null;

/** Indexable detail paths per kind (cached ten minutes; sitemaps call it several times). */
export async function indexableCatalog(): Promise<Record<CatalogKind, { slug: string; lastmod: string; revision: string }[]>> {
  if (indexCache && Date.now() - indexCache.at < 600_000) return indexCache.data;
  loading ??= loadIndex().finally(() => { loading = undefined; });
  return loading;
}

async function loadIndex() {
  const groups = new Map<string, CatalogueRow[]>();
  const related = new Map<string, CatalogueRow[]>();
  const [items, priced] = await Promise.all([
    db.skinCatalogItem.findMany({ select: { slug: true, name: true, tournament: true, weapon: true, kind: true, marketBase: true, image: true, collections: true, crates: true, minFloat: true, maxFloat: true, updatedAt: true }, orderBy: { slug: "asc" } }),
    pricedBases(),
  ]);
  const data: Record<CatalogKind, { slug: string; lastmod: string; revision: string }[]> = { skin: [], sticker: [] };
  for (const i of items) {
    if (i.kind !== "skin" && i.kind !== "sticker") continue;
    if (!isIndexable(i, priced.has(i.marketBase))) continue;
    const key = i.kind + ":" + (i.kind === "skin" ? i.weapon : i.tournament ?? i.crates[0]);
    const group = groups.get(key) ?? [];
    group.push({ name: i.name, slug: i.slug });
    groups.set(key, group);
    related.set(i.slug, group);
    data[i.kind].push({ slug: i.slug.replace(/^sticker:/, ""), lastmod: i.updatedAt.toISOString().slice(0, 10), revision: i.updatedAt.toISOString() });
  }
  relatedItems = related;
  indexCache = { at: Date.now(), data };
  return data;
}
export function resetCatalogCache(): void { indexCache = null; }

/* ──────────────────────────────── Reading ──────────────────────────────── */

export type VariantPrice = Variant & { minCents: number | null; suggestedCents: number | null; medianCents: number | null; quantity: number; page: string | null; cents: number | null };

export async function variantPrices(item: SkinCatalogItem): Promise<VariantPrice[]> {
  const vs = item.kind === "skin" ? skinVariants(item) : [{ name: item.marketBase, wear: null, quality: "Normal" as const }];
  const rows = await db.itemPrice.findMany({ where: { marketHashName: { in: vs.map((v) => v.name) } } });
  const by = new Map(rows.map((r) => [r.marketHashName, r]));
  return vs.map((v) => {
    const r = by.get(v.name);
    return { ...v, minCents: r?.minUsdCents ?? null, suggestedCents: r?.suggestedUsdCents ?? null, medianCents: r?.medianUsdCents ?? null, quantity: r?.quantity ?? 0, page: r?.itemPage ?? null, cents: r ? r.suggestedUsdCents ?? r.minUsdCents : null };
  });
}

export async function getCatalogItem(kind: CatalogKind, slug: string): Promise<SkinCatalogItem | null> {
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) return null;
  const i = await db.skinCatalogItem.findUnique({ where: { slug: kind === "sticker" ? `sticker:${slug}` : slug } }).catch(() => null);
  return i && i.kind === kind ? i : null;
}

export type HubFilters = { q?: string; rarity?: string; group?: string; page?: number };
export type HubRow = { slug: string; name: string; image: string | null; rarity: string | null; rarityColor: string | null; group: string | null; fromCents: number | null };

/** Server-side search for the /skins and /stickers hubs. `group` = category for skins, tournament for stickers. */
export async function searchCatalog(kind: CatalogKind, f: HubFilters, pageSize = 60): Promise<{ rows: HubRow[]; total: number; page: number; pages: number }> {
  const q = (f.q ?? "").trim().slice(0, 80);
  const where: Prisma.SkinCatalogItemWhereInput = {
    kind,
    ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    ...(f.rarity ? { rarity: f.rarity } : {}),
    ...(f.group ? (kind === "skin" ? { category: f.group } : { tournament: f.group }) : {}),
  };
  const total = await db.skinCatalogItem.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(f.page ?? 1)), pages);
  const items = await db.skinCatalogItem.findMany({ where, orderBy: { name: "asc" }, skip: (page - 1) * pageSize, take: pageSize });
  const names = items.flatMap((i) => (i.kind === "skin" ? skinVariants(i).map((v) => v.name) : [i.marketBase]));
  const prices = await db.itemPrice.findMany({ where: { marketHashName: { in: names } }, select: { marketHashName: true, suggestedUsdCents: true, minUsdCents: true } });
  const from = new Map<string, number>();
  for (const p of prices) {
    const c = p.suggestedUsdCents ?? p.minUsdCents;
    if (c === null) continue;
    const b = baseOf(p.marketHashName);
    if (!from.has(b) || c < from.get(b)!) from.set(b, c);
  }
  return {
    total, page, pages,
    rows: items.map((i) => ({ slug: i.kind === "sticker" ? i.slug.replace(/^sticker:/, "") : i.slug, name: i.name, image: i.image, rarity: i.rarity, rarityColor: i.rarityColor, group: kind === "skin" ? i.category : i.tournament, fromCents: from.get(i.marketBase) ?? null })),
  };
}

/** Distinct filter values for a hub. */
export async function hubFacets(kind: CatalogKind): Promise<{ rarities: string[]; groups: string[] }> {
  const [r, g] = await Promise.all([
    db.skinCatalogItem.groupBy({ by: ["rarity"], where: { kind }, _count: { _all: true } }),
    kind === "skin" ? db.skinCatalogItem.groupBy({ by: ["category"], where: { kind }, _count: { _all: true } }) : db.skinCatalogItem.groupBy({ by: ["tournament"], where: { kind }, _count: { _all: true } }),
  ]);
  return {
    rarities: r.map((x) => x.rarity).filter((x): x is string => !!x).sort(),
    groups: g.map((x) => ("category" in x ? x.category : (x as { tournament: string | null }).tournament)).filter((x): x is string => !!x).sort(),
  };
}

/** Public path of a catalogue item. */
export const itemPath = (i: Pick<SkinCatalogItem, "kind" | "slug">) => (i.kind === "sticker" ? `/stickers/${i.slug.replace(/^sticker:/, "")}` : `/skins/${i.slug}`);

/** Catalogue entry for a market hash name (used to link portfolio rows to reference pages). */
export async function catalogFor(names: string[]): Promise<Map<string, { path: string; image: string | null }>> {
  const bases = [...new Set(names.map(baseOf))];
  if (!bases.length) return new Map();
  const items = await db.skinCatalogItem.findMany({ where: { marketBase: { in: bases } }, select: { kind: true, slug: true, marketBase: true, image: true } });
  const by = new Map(items.map((i) => [i.marketBase, { path: itemPath(i), image: i.image }]));
  return new Map(names.flatMap((n) => { const c = by.get(baseOf(n)); return c ? [[n, c] as const] : []; }));
}
