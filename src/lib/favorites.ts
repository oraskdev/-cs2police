import { db } from "./db";
import { HttpError } from "./session";
import { getTool, LIVE_TOOLS } from "@/tools/registry";
import { CATEGORY_LABEL } from "@/tools/types";
import { getMap, MAPS } from "@/content/maps";
import { FAVORITES_MAX, REF_RE, type Favorite, type FavoriteKind } from "./favorites-shared";

export type StoredFavorite = Favorite & { position: number };

/** A favorite must point at something that exists: a declared tool, a map, or a tool category. */
export function isValidFavorite(f: Favorite): boolean {
  if (!REF_RE.test(f.ref)) return false;
  if (f.kind === "tool") { const t = getTool(f.ref); return !!t && (t.status === "live" || !!t.module); }
  if (f.kind === "map") return !!getMap(f.ref);
  if (f.kind === "category") return Object.prototype.hasOwnProperty.call(CATEGORY_LABEL, f.ref);
  return false;
}

const KIND_ORDER: Record<FavoriteKind, number> = { tool: 0, map: 1, category: 2 };

/** Every favorite of one user (always scoped by owner id), ordered by kind then position. */
export async function listFavorites(userId: string): Promise<StoredFavorite[]> {
  const rows = await db.userFavorite.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { kind: true, ref: true, position: true } });
  return rows
    .map((r) => ({ kind: r.kind as FavoriteKind, ref: r.ref, position: r.position }))
    .sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) || a.position - b.position);
}

async function nextPosition(userId: string, kind: FavoriteKind): Promise<number> {
  const r = await db.userFavorite.aggregate({ where: { userId, kind }, _max: { position: true } });
  return (r._max.position ?? -1) + 1;
}

export async function addFavorite(userId: string, f: Favorite): Promise<void> {
  if (!isValidFavorite(f)) throw new HttpError(400, "Unknown item.", "invalid_ref");
  const exists = await db.userFavorite.findUnique({ where: { userId_kind_ref: { userId, kind: f.kind, ref: f.ref } }, select: { id: true } });
  if (exists) return;
  if ((await db.userFavorite.count({ where: { userId } })) >= FAVORITES_MAX) throw new HttpError(409, `You can keep up to ${FAVORITES_MAX} favorites.`, "favorites_full");
  await db.userFavorite.createMany({ data: [{ userId, kind: f.kind, ref: f.ref, position: await nextPosition(userId, f.kind) }], skipDuplicates: true });
}

export async function removeFavorite(userId: string, f: Favorite): Promise<void> {
  await db.userFavorite.deleteMany({ where: { userId, kind: f.kind, ref: f.ref } });
}

export async function clearFavorites(userId: string, kind?: FavoriteKind): Promise<number> {
  return (await db.userFavorite.deleteMany({ where: { userId, ...(kind ? { kind } : {}) } })).count;
}

/** Sets the order of one kind. `refs` must be exactly the user's current favorites of that kind. */
export async function reorderFavorites(userId: string, kind: FavoriteKind, refs: string[]): Promise<void> {
  const current = await db.userFavorite.findMany({ where: { userId, kind }, select: { id: true, ref: true } });
  const byRef = new Map(current.map((c) => [c.ref, c.id]));
  if (refs.length !== current.length || new Set(refs).size !== refs.length || refs.some((r) => !byRef.has(r))) {
    throw new HttpError(400, "The new order must list each of your favorites exactly once.", "bad_order");
  }
  await db.$transaction(refs.map((ref, position) => db.userFavorite.update({ where: { id: byRef.get(ref)! }, data: { position } })));
}

/**
 * Merges favorites kept in the browser into the account: unknown items are dropped, existing ones are left alone and
 * new ones are appended in the given order. Idempotent: merging the same list twice changes nothing.
 */
export async function mergeFavorites(userId: string, items: Favorite[]): Promise<number> {
  const valid = items.filter(isValidFavorite);
  if (!valid.length) return 0;
  const existing = await db.userFavorite.findMany({ where: { userId }, select: { kind: true, ref: true, position: true } });
  const have = new Set(existing.map((e) => `${e.kind}:${e.ref}`));
  const next: Record<string, number> = {};
  for (const e of existing) next[e.kind] = Math.max(next[e.kind] ?? 0, e.position + 1);
  let room = FAVORITES_MAX - existing.length;
  const data: { userId: string; kind: FavoriteKind; ref: string; position: number }[] = [];
  for (const f of valid) {
    const key = `${f.kind}:${f.ref}`;
    if (have.has(key) || room <= 0) continue;
    have.add(key);
    room--;
    const position = next[f.kind] ?? 0;
    next[f.kind] = position + 1;
    data.push({ userId, kind: f.kind, ref: f.ref, position });
  }
  if (!data.length) return 0;
  return (await db.userFavorite.createMany({ data, skipDuplicates: true })).count;
}

/** Admin: how many accounts favorited each item. Aggregate counts only; never who. */
export async function favoriteCounts(kind?: FavoriteKind, limit = 25): Promise<{ kind: string; ref: string; n: number }[]> {
  const rows = await db.userFavorite.groupBy({ by: ["kind", "ref"], where: kind ? { kind } : undefined, _count: { _all: true }, orderBy: [{ _count: { ref: "desc" } }, { ref: "asc" }], take: limit });
  return rows.map((r) => ({ kind: r.kind, ref: r.ref, n: r._count._all }));
}

export type FavoritesCatalog = {
  tools: Record<string, { name: string; blurb: string }>;
  maps: Record<string, { name: string; file: string }>;
  categories: Record<string, { label: string }>;
};

/** Display names for favorites and recents, sent to the favorites UI. Only live tools are included. */
export function favoritesCatalog(): FavoritesCatalog {
  return {
    tools: Object.fromEntries(LIVE_TOOLS.map((t) => [t.slug, { name: t.name, blurb: t.blurb }])),
    maps: Object.fromEntries(MAPS.map((m) => [m.slug, { name: m.name, file: m.file }])),
    categories: Object.fromEntries(Object.entries(CATEGORY_LABEL).map(([id, label]) => [id, { label }])),
  };
}
