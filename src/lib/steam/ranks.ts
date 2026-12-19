/**
 * Pure helpers for showing CS2 ranks. Rank numbers and ratings are shown exactly as the data provider reports them;
 * nothing here estimates, rounds up or fills in a missing rank.
 */
export const CS2_RANKS = ["Silver I", "Silver II", "Silver III", "Silver IV", "Silver Elite", "Silver Elite Master", "Gold Nova I", "Gold Nova II", "Gold Nova III", "Gold Nova Master", "Master Guardian I", "Master Guardian II", "Master Guardian Elite", "Distinguished Master Guardian", "Legendary Eagle", "Legendary Eagle Master", "Supreme Master First Class", "Global Elite"] as const;

/** Skill group name for 1–18 (Competitive per map, and Wingman). Anything else is shown as its number. */
export const rankName = (r: number): string => CS2_RANKS[r - 1] ?? `Rank ${r}`;

/** The six badge families, used only to colour a badge. */
export function rankFamily(r: number): "silver" | "nova" | "guardian" | "eagle" | "supreme" | "global" | "unknown" {
  if (!Number.isInteger(r) || r < 1 || r > 18) return "unknown";
  return r <= 6 ? "silver" : r <= 10 ? "nova" : r <= 14 ? "guardian" : r <= 16 ? "eagle" : r === 17 ? "supreme" : "global";
}

export const mapLabel = (m: string): string => { const t = m.replace(/^(de|cs|ar)_/, ""); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Our map page slug for a map code, when we have one. */
export const mapSlug = (m: string): string => m.replace(/^(de|cs|ar)_/, "").toLowerCase();

/** Premier CS Rating colour tiers: the colour changes every 5,000 points (Valve's in-game display). */
export const PREMIER_TIERS = [
  { min: 30000, name: "Gold", color: "#f5c542" },
  { min: 25000, name: "Red", color: "#eb4b4b" },
  { min: 20000, name: "Pink", color: "#d32ee6" },
  { min: 15000, name: "Purple", color: "#8847ff" },
  { min: 10000, name: "Blue", color: "#4b69ff" },
  { min: 5000, name: "Light blue", color: "#8cc6ff" },
  { min: 0, name: "Grey", color: "#b0c3d9" },
] as const;
export type PremierTier = (typeof PREMIER_TIERS)[number] & { from: number; to: number | null; toNext: number | null };

export function premierTier(rating: number): PremierTier | null {
  if (!Number.isFinite(rating) || rating < 0) return null;
  const i = PREMIER_TIERS.findIndex((t) => rating >= t.min);
  const t = PREMIER_TIERS[i];
  const next = i > 0 ? PREMIER_TIERS[i - 1].min : null;
  return { ...t, from: t.min, to: next === null ? null : next - 1, toNext: next === null ? null : next - Math.floor(rating) };
}

export type MapRank = { map: string; rank: number };
/** Highest and lowest ranked maps. With one map, or all maps equal, there is no "best" or "worst" to name. */
export function mapRankSpread(ranks: MapRank[]): { best: MapRank[]; worst: MapRank[]; spread: number } | null {
  const valid = ranks.filter((r) => Number.isInteger(r.rank) && r.rank >= 1 && r.rank <= 18);
  if (valid.length < 2) return null;
  const hi = Math.max(...valid.map((r) => r.rank)), lo = Math.min(...valid.map((r) => r.rank));
  if (hi === lo) return null;
  return { best: valid.filter((r) => r.rank === hi), worst: valid.filter((r) => r.rank === lo), spread: hi - lo };
}
/** Highest rank first, then map name, so the grid order is stable. */
export const sortMapRanks = (ranks: MapRank[]): MapRank[] => [...ranks].sort((a, b) => b.rank - a.rank || a.map.localeCompare(b.map));

export type Outcome = "win" | "loss" | "tie" | null;
/** Wins, losses and ties among the listed recent matches; matches without a result are counted separately. */
export function recentForm(matches: { outcome: Outcome; map: string | null }[]) {
  const total = { win: 0, loss: 0, tie: 0, unknown: 0 };
  const perMap = new Map<string, { win: number; loss: number; tie: number }>();
  for (const m of matches) {
    if (!m.outcome) { total.unknown++; continue; }
    total[m.outcome]++;
    if (m.map) { const row = perMap.get(m.map) ?? { win: 0, loss: 0, tie: 0 }; row[m.outcome]++; perMap.set(m.map, row); }
  }
  const decided = total.win + total.loss + total.tie;
  return { ...total, decided, winPct: decided ? Math.round((total.win / decided) * 100) : null, perMap: [...perMap.entries()].map(([map, r]) => ({ map, ...r })).sort((a, b) => b.win + b.loss + b.tie - (a.win + a.loss + a.tie) || a.map.localeCompare(b.map)) };
}

/** Maps that have a guide page at /maps/{slug} (kept in step with src/content/maps by a unit test). */
export const MAP_PAGES = ["ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke", "overpass", "train", "vertigo"] as const;
export const hasMapPage = (m: string): boolean => (MAP_PAGES as readonly string[]).includes(mapSlug(m));
