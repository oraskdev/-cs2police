/** Client-safe types and image helpers for the vendored ByMykel/CSGO-API snapshot (no validation library here). */

/** Only Valve-operated Steam CDN hosts are kept; any other image host (for example a GitHub mirror) is dropped. */
const ECON = "https://community.akamai.steamstatic.com/economy/image/";
const CDN = "https://cdn.steamstatic.com/apps/730/icons/";

/** Compact image reference: "e:<hash>" (economy image) or "c:<path>" (cdn.steamstatic.com icon). Empty = none. */
export function encodeImage(url: unknown): string {
  if (typeof url !== "string") return "";
  if (url.startsWith(ECON) && /^[A-Za-z0-9_\-/.]+$/.test(url.slice(ECON.length))) return "e:" + url.slice(ECON.length);
  if (url.startsWith(CDN) && /^[A-Za-z0-9_\-/.]+$/.test(url.slice(CDN.length))) return "c:" + url.slice(CDN.length);
  return "";
}
export function decodeImage(code: string): string | null {
  if (code.startsWith("e:")) return ECON + code.slice(2);
  if (code.startsWith("c:")) return CDN + code.slice(2);
  return null;
}

export type StickerRow = [defIndex: number, name: string, rarity: number, type: number, tournament: number, effect: number, source: number, image: string];

export type StickerDataset = {
  v: 1;
  source: { repo: string; commit: string; fetchedAt: string; file: string };
  rarities: { name: string; color: string }[];
  types: string[];
  tournaments: string[];
  effects: string[];
  /** Capsule (crate) or collection name the sticker comes from, if any. */
  sources: string[];
  rows: StickerRow[];
};

/** Rarity order used for sorting and the filter menu (lowest to highest). */
export const RARITY_ORDER = ["Default", "High Grade", "Remarkable", "Exotic", "Extraordinary", "Contraband"];

export type DopplerEntry = {
  weapon: string;
  weaponId: string;
  defIndex: number | null;
  finish: "Doppler" | "Gamma Doppler";
  phase: string;
  paintIndex: number;
  /** Internal paint kit name from the game's items_game.txt, e.g. am_doppler_phase2. */
  paintKit: string;
  image: string;
};

export type DopplerDataset = { v: 1; source: StickerDataset["source"]; entries: DopplerEntry[] };

/** Steam economy images accept a size suffix; ask for a small rendition for thumbnails. CDN icons are already small. */
export function thumb(url: string | null, px = 128): string | null {
  if (!url) return null;
  return url.startsWith(ECON) ? `${url}/${px}fx${px}f` : url;
}
