import type { GscRow } from "./gsc-core";
import { searchRange, type GscClient } from "./gsc";

type Window = { start: string; end: string };
type Metric = Pick<GscRow, "clicks" | "impressions" | "position">;
const dimensions = ["page", "device", "country", "query"] as const;
type Dimension = typeof dimensions[number];

// Never write raw query text, profile URLs or query parameters to operational logs.
const pages = [
  "/", "/tools", "/cs2-report-bot", "/cs2-cheat-checker", "/chrome-extension", "/report-now",
  "/guides/nvidia-reflex-and-amd-anti-lag-in-cs2", "/guides/vac-ban-vs-game-ban",
  "/guides/cs2-audio-settings-guide", "/news/when-major-coaches-can-speak-during-cs2-matches",
];
function label(dim: Dimension, key: string) {
  if (dim === "page") return pages.find(p => key === "https://cs2police.com" + p);
  if (dim === "device") return /^(DESKTOP|MOBILE|TABLET)$/.test(key) ? key : undefined;
  if (dim === "country") return /^[a-z]{3}$/.test(key) ? key : undefined;
  if (/cs2[\s.-]*police/i.test(key)) return "Brand";
  if (/reflex|anti[ -]?lag/i.test(key)) return "Reflex and Anti-Lag";
  if (/report[ -]?bot/i.test(key)) return "Report bots";
  if (/\bvac\b|game ban/i.test(key)) return "Ban checks";
  return "Other disclosed terms";
}

export function segments(dim: Dimension, rows: GscRow[]) {
  const values = new Map<string, Metric>();
  for (const row of rows) {
    const name = label(dim, row.keys?.[0] ?? "");
    if (!name || row.impressions <= 0) continue;
    const prev = values.get(name);
    const impressions = (prev?.impressions ?? 0) + row.impressions;
    const weighted = (prev ? prev.position * prev.impressions : 0) + row.position * row.impressions;
    values.set(name, { impressions, clicks: (prev?.clicks ?? 0) + row.clicks, position: weighted / impressions });
  }
  return values;
}

export async function searchBreakdown(c: GscClient, ranges: { previous: Window; current: Window }) {
  const groups = [];
  for (const dimension of dimensions) {
    const get = async (w: Window) => {
      const rows = await searchRange(c, [dimension], w.start, w.end, 25000, "final");
      return { values: segments(dimension, rows), rows: rows.length };
    };
    const [before, after] = await Promise.all([get(ranges.previous), get(ranges.current)]);
    const names = new Set([...before.values.keys(), ...after.values.keys()]);
    const items = Array.from(names, name => ({ name, previous: before.values.get(name) ?? null, current: after.values.get(name) ?? null }))
      .sort((a,b) => (b.previous?.impressions ?? -1) - (a.previous?.impressions ?? -1)).slice(0,10);
    groups.push({ dimension, items, previousRows: before.rows, currentRows: after.rows });
  }
  return groups;
}
