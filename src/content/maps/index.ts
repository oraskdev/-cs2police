import { ancient } from "./ancient";
import { anubis } from "./anubis";
import { cache } from "./cache";
import { dust2 } from "./dust2";
import { inferno } from "./inferno";
import { mirage } from "./mirage";
import { nuke } from "./nuke";
import { overpass } from "./overpass";
import { train } from "./train";
import { vertigo } from "./vertigo";
import type { GameMap } from "./types";

export * from "./types";

/** Active Duty maps first (alphabetical), then reserve maps. */
export const MAPS: GameMap[] = [ancient, anubis, cache, dust2, inferno, mirage, nuke, overpass, train, vertigo];

const bySlug = new Map(MAPS.map((m) => [m.slug, m]));

export function getMap(slug: string): GameMap | undefined {
  return bySlug.get(slug);
}

export const ACTIVE_DUTY_MAPS = MAPS.filter((m) => m.status === "active-duty");
export const RESERVE_MAPS = MAPS.filter((m) => m.status === "reserve");
export const TOTAL_CALLOUTS = MAPS.reduce((n, m) => n + m.callouts.length, 0);

const GENERIC = new Set(["t-spawn", "ct-spawn", "a-site", "b-site", "mid", "top-mid"]);

/** Three distinctive callouts used to make each map's meta description unique. */
export function signatureCallouts(m: GameMap): string[] {
  const pool = m.callouts.filter((c) => !GENERIC.has(c.id) && c.name.length >= 4 && c.name.length <= 12);
  const step = Math.floor(pool.length / 3);
  return [pool[0], pool[step], pool[step * 2]].map((c) => c.name);
}

export function mapSeo(m: GameMap): { title: string; description: string; h1: string; path: string } {
  const [a, b, c] = signatureCallouts(m);
  return {
    title: `${m.name} Callouts: Every CS2 ${m.name} Callout Explained`,
    description: `All ${m.callouts.length} ${m.name} callouts for CS2 on an original labelled schematic, grouped by area with plain descriptions, from ${a} and ${b} to ${c}.`,
    h1: `${m.name} callouts`,
    path: `/maps/${m.slug}`,
  };
}
