/** Typed data model for the Maps section. All coordinates are in schematic viewBox units, not game units. */

export const VIEWBOX = { w: 600, h: 660 } as const;
const COL = 50;
const ROW = 55;
const INSET = 3;

export type MapArea = "T side" | "Mid" | "A site" | "B site" | "CT side";
export const AREA_ORDER: MapArea[] = ["T side", "Mid", "A site", "B site", "CT side"];

export type Callout = {
  /** Stable id, unique within a map (slug of the name). */
  id: string;
  name: string;
  aliases: string[];
  area: MapArea;
  /** One sentence saying where the position is. */
  description: string;
  /** Zone rectangle on the original schematic (viewBox units). */
  x: number;
  y: number;
  w: number;
  h: number;
};

export type MapFrame = { label: string; x: number; y: number; w: number; h: number };

export type MapStatus = "active-duty" | "reserve";

export type GameMap = {
  slug: string;
  name: string;
  /** Game file name, e.g. de_mirage. */
  file: string;
  type: "Bomb defusal";
  status: MapStatus;
  sites: string[];
  /** 3–5 original sentences. */
  overview: string[];
  /** One-line note on pool status, backed by `sources`. */
  poolNote: string;
  callouts: Callout[];
  /** Pairs of callout ids joined by a path line on the schematic. */
  links: [string, string][];
  /** Optional labelled outlines, e.g. a lower level. */
  frames?: MapFrame[];
  faq: { q: string; a: string }[];
  sources: { label: string; url: string }[];
  updated: string;
};

export function calloutId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Build a callout from schematic grid cells (12 columns x 12 rows).
 * The grid is our own abstract layout: T side at the bottom, CT side at the top.
 */
export function c(name: string, aliases: string[], area: MapArea, description: string, gx: number, gy: number, gw: number, gh: number): Callout {
  return {
    id: calloutId(name), name, aliases, area, description,
    x: gx * COL + INSET, y: gy * ROW + INSET, w: gw * COL - INSET * 2, h: gh * ROW - INSET * 2,
  };
}

export function frame(label: string, gx: number, gy: number, gw: number, gh: number): MapFrame {
  return { label, x: gx * COL, y: gy * ROW, w: gw * COL, h: gh * ROW };
}

/** Turn name pairs into id pairs. */
export function links(pairs: [string, string][]): [string, string][] {
  return pairs.map(([a, b]) => [calloutId(a), calloutId(b)]);
}

export const UPDATED = "2026-12-06";

export const POOL_SOURCES = [
  { label: "Dust2.us — Valve announce the return of Cache to Active Duty (22 June 2026)", url: "https://www.dust2.us/news/75298/breaking-valve-announce-the-return-of-cache-to-active-duty-after-seven-years" },
];

export function calloutSources(slug: string, name: string) {
  return [
    { label: `Total CS — ${name} callouts`, url: `https://totalcsgo.com/callouts/${slug}` },
    { label: `CSDB — ${name} callouts and map guide`, url: `https://csdb.gg/maps/${slug}/` },
    ...POOL_SOURCES,
  ];
}

export const ACTIVE_NOTE = "In the Active Duty pool used by Premier as of the July 2026 Premier Season Five update (Ancient, Anubis, Cache, Dust II, Inferno, Mirage, Nuke).";
