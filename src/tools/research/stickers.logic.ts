import { RARITY_ORDER, decodeImage, type StickerDataset, type StickerRow } from "./shared";

export type StickerFilter = { q: string; rarity: number | -1; type: number | -1; tournament: number | -1; effect: number | -1; sort: "newest" | "oldest" | "name" | "rarity" };
export const DEFAULT_FILTER: StickerFilter = { q: "", rarity: -1, type: -1, tournament: -1, effect: -1, sort: "newest" };
export const PAGE_SIZE = 48;

export type Sticker = { defIndex: number; name: string; rarity: string; rarityColor: string; type: string; tournament: string | null; effect: string; source: string | null; image: string | null };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[|()\-_.,:]+/g, " ").replace(/\s+/g, " ").trim();

/** Precomputed lowercase haystack per row (name + tournament + capsule), built once per dataset. */
export function buildHaystacks(d: StickerDataset): string[] {
  return d.rows.map((r) => norm([r[1], r[4] >= 0 ? d.tournaments[r[4]] : "", r[6] >= 0 ? d.sources[r[6]] : ""].join(" ")));
}

export function filterStickers(d: StickerDataset, hay: string[], f: StickerFilter): StickerRow[] {
  // "Sticker" is stripped from every name, so it never narrows a search.
  const words = norm(f.q).split(" ").filter((w) => w && w !== "sticker" && w !== "stickers");
  const out: StickerRow[] = [];
  for (let i = 0; i < d.rows.length; i++) {
    const r = d.rows[i];
    if (f.rarity !== -1 && r[2] !== f.rarity) continue;
    if (f.type !== -1 && r[3] !== f.type) continue;
    if (f.tournament !== -1 && r[4] !== f.tournament) continue;
    if (f.effect !== -1 && r[5] !== f.effect) continue;
    if (words.length && !words.every((w) => hay[i].includes(w))) continue;
    out.push(r);
  }
  const rank = (r: StickerRow) => { const i = RARITY_ORDER.indexOf(d.rarities[r[2]].name); return i < 0 ? 99 : i; };
  if (f.sort === "newest") out.sort((a, b) => b[0] - a[0]);
  else if (f.sort === "oldest") out.sort((a, b) => a[0] - b[0]);
  else if (f.sort === "name") out.sort((a, b) => a[1].localeCompare(b[1]));
  else out.sort((a, b) => rank(b) - rank(a) || b[0] - a[0]);
  return out;
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: items.slice((p - 1) * size, p * size), page: p, pages };
}

export function expand(d: StickerDataset, r: StickerRow): Sticker {
  return {
    defIndex: r[0], name: r[1], rarity: d.rarities[r[2]].name, rarityColor: d.rarities[r[2]].color, type: d.types[r[3]],
    tournament: r[4] >= 0 ? d.tournaments[r[4]] : null, effect: d.effects[r[5]], source: r[6] >= 0 ? d.sources[r[6]] : null, image: decodeImage(r[7]),
  };
}

/** Facet counts for a filter menu, so empty options can be hidden. */
export function counts(d: StickerDataset, col: 2 | 3 | 4 | 5): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of d.rows) m.set(r[col], (m.get(r[col]) ?? 0) + 1);
  return m;
}
