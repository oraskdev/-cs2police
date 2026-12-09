/**
 * Pure transforms and validators for the ByMykel/CSGO-API dataset (MIT licence, built from CS2 game files).
 * Used by scripts/refresh-ByMykel.ts to build the vendored snapshot and by unit tests. No I/O here.
 */
import { z } from "zod";
import { encodeImage, decodeImage, type StickerDataset, type StickerRow, type DopplerEntry, type DopplerDataset } from "./shared";

export * from "./shared";

export const BYMYKEL_REPO = "ByMykel/CSGO-API";
export const BYMYKEL_REPO_URL = "https://github.com/ByMykel/CSGO-API";
export const rawUrl = (commit: string, file: string) => `https://raw.githubusercontent.com/${BYMYKEL_REPO}/${commit}/public/api/en/${file}`;

const Named = z.object({ name: z.string() }).passthrough();
const RawSticker = z.object({
  id: z.string(),
  name: z.string().min(1),
  def_index: z.union([z.string(), z.number()]),
  rarity: z.object({ name: z.string(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }).passthrough(),
  type: z.string().nullable().optional(),
  effect: z.string().nullable().optional(),
  tournament: z.object({ id: z.number(), name: z.string() }).nullable().optional(),
  crates: z.array(Named).optional(),
  collections: z.array(Named).optional(),
  image: z.string().nullable().optional(),
}).passthrough();

export function buildStickerDataset(raw: unknown, meta: { commit: string; fetchedAt: string }): StickerDataset {
  const arr = z.array(z.unknown()).parse(raw);
  const rarities: { name: string; color: string }[] = [];
  const idx = (list: string[], v: string) => { let i = list.indexOf(v); if (i < 0) { i = list.length; list.push(v); } return i; };
  const types: string[] = [], tournaments: string[] = [], effects: string[] = [], sources: string[] = [];
  const rows: StickerRow[] = [];
  const seen = new Set<number>();
  let rejected = 0;
  for (const item of arr) {
    const p = RawSticker.safeParse(item);
    if (!p.success) { rejected++; continue; }
    const s = p.data;
    const def = Number(s.def_index);
    if (!Number.isInteger(def) || def <= 0 || seen.has(def)) { rejected++; continue; }
    seen.add(def);
    let r = rarities.findIndex((x) => x.name === s.rarity.name);
    if (r < 0) { r = rarities.length; rarities.push({ name: s.rarity.name, color: s.rarity.color.toLowerCase() }); }
    const name = s.name.replace(/^Sticker \| /, "").trim();
    const src = s.crates?.[0]?.name ?? s.collections?.[0]?.name;
    rows.push([def, name, r, idx(types, s.type ?? "Other"), s.tournament ? idx(tournaments, s.tournament.name) : -1, idx(effects, s.effect ?? "Other"), src ? idx(sources, src) : -1, encodeImage(s.image)]);
  }
  if (rejected > arr.length * 0.02) throw new Error(`Too many invalid sticker records: ${rejected} of ${arr.length}`);
  rows.sort((a, b) => a[0] - b[0]);
  return { v: 1, source: { repo: BYMYKEL_REPO, commit: meta.commit, fetchedAt: meta.fetchedAt, file: "public/api/en/stickers.json" }, rarities, types, tournaments, effects, sources, rows };
}

/** Structural validation of a built (or loaded) sticker snapshot. Throws with a reason. */
export function validateStickerDataset(d: StickerDataset, minRows = 5000): void {
  if (d.v !== 1) throw new Error("Unknown dataset version");
  if (!/^[0-9a-f]{40}$/.test(d.source.commit)) throw new Error("Dataset commit must be a full SHA");
  if (d.rows.length < minRows) throw new Error(`Only ${d.rows.length} stickers (expected at least ${minRows})`);
  for (const row of d.rows) {
    const [def, name, r, t, tour, eff, src, img] = row;
    if (!Number.isInteger(def) || def <= 0) throw new Error(`Bad def_index ${def}`);
    if (!name) throw new Error(`Empty name for ${def}`);
    if (!d.rarities[r] || !d.types[t] || !d.effects[eff]) throw new Error(`Bad lookup index in ${def}`);
    if (tour !== -1 && !d.tournaments[tour]) throw new Error(`Bad tournament index in ${def}`);
    if (src !== -1 && !d.sources[src]) throw new Error(`Bad source index in ${def}`);
    if (img && !decodeImage(img)) throw new Error(`Bad image code in ${def}`);
  }
  const withImg = d.rows.filter((r) => r[7]).length;
  if (withImg < d.rows.length * 0.9) throw new Error(`Only ${withImg} of ${d.rows.length} stickers have a Steam CDN image`);
}

/** Refresh guard: the new payload must not be smaller than 90% of the current one. */
export function acceptRefresh(oldCount: number, newCount: number): { ok: boolean; reason?: string } {
  if (oldCount > 0 && newCount < Math.ceil(oldCount * 0.9)) return { ok: false, reason: `New payload has ${newCount} records, fewer than 90% of the current ${oldCount}` };
  return { ok: true };
}

/* ------------------------------ Doppler phases ------------------------------ */

const RawSkin = z.object({
  name: z.string(),
  weapon: z.object({ id: z.string(), name: z.string(), weapon_id: z.number().optional() }).passthrough(),
  category: z.object({ name: z.string() }).passthrough().optional(),
  pattern: z.object({ id: z.string(), name: z.string() }).passthrough().nullable().optional(),
  paint_index: z.union([z.string(), z.number()]),
  phase: z.string().optional(),
  image: z.string().nullable().optional(),
  min_float: z.number().nullable().optional(),
  max_float: z.number().nullable().optional(),
}).passthrough();

/** Phase label → token that must appear in the internal paint kit name. This is a consistency check, not a mapping source. */
const PHASE_TOKEN: Record<string, RegExp> = {
  "Phase 1": /phase1/, "Phase 2": /phase2/, "Phase 3": /phase3/, "Phase 4": /phase4/,
  Ruby: /ruby/, Sapphire: /sapphire/, "Black Pearl": /blackpearl/, Emerald: /emerald/,
};

export function buildDopplerDataset(raw: unknown, meta: { commit: string; fetchedAt: string }): DopplerDataset {
  const arr = z.array(z.unknown()).parse(raw);
  const entries: DopplerEntry[] = [];
  for (const item of arr) {
    const p = RawSkin.safeParse(item);
    if (!p.success || !p.data.phase || !p.data.pattern) continue;
    const s = p.data;
    const finish = s.pattern!.name;
    if (finish !== "Doppler" && finish !== "Gamma Doppler") continue;
    const token = PHASE_TOKEN[s.phase!];
    if (!token) throw new Error(`Unknown phase label "${s.phase}" on ${s.name}`);
    if (!token.test(s.pattern!.id)) throw new Error(`Phase "${s.phase}" does not match paint kit ${s.pattern!.id} on ${s.name}`);
    const image = encodeImage(s.image);
    if (!image) throw new Error(`No Steam CDN image for ${s.name} ${s.phase}`);
    entries.push({ weapon: s.weapon.name, weaponId: s.weapon.id, defIndex: s.weapon.weapon_id ?? null, finish, phase: s.phase!, paintIndex: Number(s.paint_index), paintKit: s.pattern!.id, image });
  }
  entries.sort((a, b) => a.weapon.localeCompare(b.weapon) || a.paintIndex - b.paintIndex);
  return { v: 1, source: { repo: BYMYKEL_REPO, commit: meta.commit, fetchedAt: meta.fetchedAt, file: "public/api/en/skins.json" }, entries };
}

export function validateDopplerDataset(d: DopplerDataset, minEntries = 100): void {
  if (d.entries.length < minEntries) throw new Error(`Only ${d.entries.length} Doppler entries`);
  // One paint index must always mean the same phase, whatever the weapon.
  const byIndex = new Map<number, string>();
  for (const e of d.entries) {
    if (!Number.isInteger(e.paintIndex) || e.paintIndex <= 0) throw new Error(`Bad paint index on ${e.weapon}`);
    const prev = byIndex.get(e.paintIndex);
    if (prev && prev !== `${e.finish}|${e.phase}`) throw new Error(`Paint index ${e.paintIndex} maps to two phases`);
    byIndex.set(e.paintIndex, `${e.finish}|${e.phase}`);
    if (!decodeImage(e.image)) throw new Error(`Bad image on ${e.weapon}`);
  }
}

