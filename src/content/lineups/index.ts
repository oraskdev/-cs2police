import { LINEUPS, SNAPSHOT_COMMIT } from "./data";
import { LINEUP_MAPS, type GrenadeType, type Lineup } from "./types";

export * from "./types";
export { LINEUPS, SNAPSHOT_COMMIT };

const byId = new Map(LINEUPS.map((l) => [l.id, l]));
export function getLineup(id: string): Lineup | undefined {
  return byId.get(id);
}

export function lineupCount(map?: string, type?: GrenadeType): number {
  return LINEUPS.filter((l) => (!map || l.map === map) && (!type || l.type === type)).length;
}

/** Maps with at least `min` distinct lineup names of this type (a four-option quiz needs four). */
export function quizMaps(type: GrenadeType, min = 4): string[] {
  return LINEUP_MAPS.filter((m) => new Set(LINEUPS.filter((l) => l.map === m && l.type === type).map((l) => l.name.toLowerCase())).size >= min);
}
