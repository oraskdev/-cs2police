/** One grenade lineup from the vendored CS2-annotations snapshot (MIT). Coordinates are Source 2 world units. */
export type GrenadeType = "smoke" | "flash" | "molotov" | "he";

export type Lineup = {
  /** `${map}-${first 8 hex of the upstream annotation id}`; stable across re-imports of the same upstream node. */
  id: string;
  /** Map slug without the de_ prefix, matching /maps/[slug] where we have a map page. */
  map: string;
  type: GrenadeType;
  /** The upstream title, e.g. "Smoke heaven". */
  name: string;
  /** Upstream note for the standing position (may be empty). */
  standNote: string;
  /** Upstream note for the aim point, often the throw type (may be empty). */
  aimNote: string;
  jump: boolean;
  /** Where to stand: world x, y, z. */
  stand: number[];
  /** View angle at the aim point recorded by the author: pitch, yaw (degrees). */
  aim: number[];
  /** Where the grenade ends up (the guide's target circle): world x, y, z. */
  land: number[];
  /** Radius of the guide's target circle in world units, when set. */
  radius: number | null;
};

export const GRENADE_TYPES: GrenadeType[] = ["smoke", "flash", "molotov", "he"];
export const GRENADE_LABEL: Record<GrenadeType, string> = { smoke: "Smoke", flash: "Flashbang", molotov: "Molotov / incendiary", he: "HE grenade" };

/** Maps covered by the snapshot (kept here so validation code does not need to load the full data file). */
export const LINEUP_MAPS = ["ancient", "anubis", "dust2", "inferno", "mirage", "nuke", "overpass", "train", "vertigo"] as const;
export type LineupMap = (typeof LINEUP_MAPS)[number];
export const LINEUP_MAP_NAME: Record<LineupMap, string> = {
  ancient: "Ancient", anubis: "Anubis", dust2: "Dust II", inferno: "Inferno", mirage: "Mirage", nuke: "Nuke", overpass: "Overpass", train: "Train", vertigo: "Vertigo",
};

export const LINEUP_SOURCE = {
  repo: "ReneRebsdorf/CS2-annotations",
  url: "https://github.com/ReneRebsdorf/CS2-annotations",
  licence: "MIT",
  copyright: "Copyright (c) 2025 Rene Rebsdorf",
  workshop: "https://steamcommunity.com/sharedfiles/filedetails/?id=3397847952",
  snapshotDate: "2026-12-09",
};
