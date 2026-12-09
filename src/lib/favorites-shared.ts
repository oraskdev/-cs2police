/** Client-safe favorites constants and types (no database imports). */

export const FAVORITE_KINDS = ["tool", "map", "category"] as const;
export type FavoriteKind = (typeof FAVORITE_KINDS)[number];
export type Favorite = { kind: FavoriteKind; ref: string };

/** Per-account cap across all kinds. */
export const FAVORITES_MAX = 100;
/** Recently used tools kept in the browser (never sent to the server). */
export const RECENT_TOOLS_MAX = 20;

export const REF_RE = /^[a-z0-9-]{1,80}$/;

export const isFavoriteKind = (k: unknown): k is FavoriteKind => typeof k === "string" && (FAVORITE_KINDS as readonly string[]).includes(k);

/** Keeps the first occurrence of each kind+ref, drops malformed entries. */
export function dedupeFavorites(list: unknown): Favorite[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Favorite[] = [];
  for (const x of list) {
    if (!x || typeof x !== "object") continue;
    const { kind, ref } = x as Record<string, unknown>;
    if (!isFavoriteKind(kind) || typeof ref !== "string" || !REF_RE.test(ref)) continue;
    const k = `${kind}:${ref}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ kind, ref });
  }
  return out;
}

/** Moves one item of a kind up or down within that kind, keeping other kinds in place. */
export function moveFavorite(list: Favorite[], f: Favorite, dir: -1 | 1): Favorite[] {
  const same = list.filter((x) => x.kind === f.kind);
  const i = same.findIndex((x) => x.ref === f.ref);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= same.length) return list;
  [same[i], same[j]] = [same[j], same[i]];
  let k = 0;
  return list.map((x) => (x.kind === f.kind ? same[k++] : x));
}
