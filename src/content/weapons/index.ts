/**
 * CS2 weapon reference data and damage maths. Every number comes from src/tools/research/data/weapons.json, which
 * scripts/refresh-weapon-vdata.ts builds from CS2's own scripts/weapons.vdata and scripts/items/items_game.txt
 * (mirrored by SteamDatabase/GameTracking-CS2, pinned commit). See docs/DATA_SOURCES.md.
 */
import raw from "@/tools/research/data/weapons.json";
import type { WeaponStats } from "@/tools/research/vdata";
import { NOTES } from "./notes";

export type Side = "t" | "ct";
export type WeaponCategory = "pistol" | "submachinegun" | "rifle" | "sniper_rifle" | "shotgun" | "machinegun" | "taser";
export type Weapon = Omit<WeaponStats, "type"> & { name: string; slug: string; type: WeaponCategory; defIndex: number; sides: Side[] };

type Source = { repo: string; commit: string; file: string; itemsFile: string; build: string; buildDate: string; fetchedAt: string };
const data = raw as unknown as { source: Source; weapons: (Omit<Weapon, "slug">)[] };

export const WEAPON_SOURCE = {
  ...data.source,
  vdataUrl: `https://github.com/${data.source.repo}/blob/${data.source.commit}/${data.source.file}`,
  itemsUrl: `https://github.com/${data.source.repo}/blob/${data.source.commit}/${data.source.itemsFile}`,
  repoUrl: `https://github.com/${data.source.repo}`,
  /** Hitgroup multipliers are engine values, not stored per weapon in the game files. */
  hitgroupUrl: "https://counterstrikewiki.com/Armor_and_Damage_System",
};

/** Page last-modified date: the day the game data was fetched. */
export const WEAPONS_UPDATED = data.source.fetchedAt;

export function weaponSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const CATEGORY_ORDER: WeaponCategory[] = ["pistol", "submachinegun", "rifle", "sniper_rifle", "shotgun", "machinegun", "taser"];
export const CATEGORY_LABEL: Record<WeaponCategory, string> = {
  pistol: "Pistol", submachinegun: "SMG", rifle: "Rifle", sniper_rifle: "Sniper rifle", shotgun: "Shotgun", machinegun: "Machine gun", taser: "Zeus",
};
export const CATEGORY_PLURAL: Record<WeaponCategory, string> = {
  pistol: "Pistols", submachinegun: "SMGs", rifle: "Rifles", sniper_rifle: "Sniper rifles", shotgun: "Shotguns", machinegun: "Machine guns", taser: "Zeus x27",
};

export const WEAPONS: Weapon[] = data.weapons
  .map((w) => ({ ...w, slug: weaponSlug(w.name) }))
  .sort((a, b) => CATEGORY_ORDER.indexOf(a.type) - CATEGORY_ORDER.indexOf(b.type) || (a.price ?? 0) - (b.price ?? 0) || a.name.localeCompare(b.name));

const bySlug = new Map(WEAPONS.map((w) => [w.slug, w]));
export function getWeapon(slug: string): Weapon | undefined {
  return bySlug.get(slug);
}

export function weaponNote(w: Weapon): string | undefined {
  return NOTES[w.id];
}

export function sideLabel(w: Pick<Weapon, "sides">): string {
  return w.sides.length === 2 ? "Both teams" : w.sides[0] === "t" ? "Terrorists only" : "Counter-Terrorists only";
}

export function silencerLabel(w: Pick<Weapon, "silencer">): string | null {
  return w.silencer === "integrated" ? "Built-in suppressor" : w.silencer === "detachable" ? "Removable suppressor" : null;
}

/** Rounds per minute from the primary-mode cycle time. */
export function rpm(w: Pick<Weapon, "cycleTime">): number {
  return Math.round(60 / w.cycleTime);
}

export type HitGroup = "head" | "chest" | "stomach" | "arms" | "legs";
export const HITGROUPS: { key: HitGroup; label: string; mult: (w: Pick<Weapon, "headshotMultiplier">) => number; armour: "helmet" | "kevlar" | null }[] = [
  { key: "head", label: "Head", mult: (w) => w.headshotMultiplier, armour: "helmet" },
  { key: "chest", label: "Chest", mult: () => 1, armour: "kevlar" },
  { key: "stomach", label: "Stomach", mult: () => 1.25, armour: "kevlar" },
  { key: "arms", label: "Arms", mult: () => 1, armour: "kevlar" },
  { key: "legs", label: "Legs", mult: () => 0.75, armour: null },
];

export type Armour = "none" | "kevlar" | "helmet";
export const ARMOUR_LABEL: Record<Armour, string> = { none: "No armour", kevlar: "Kevlar only", helmet: "Kevlar + helmet" };

/** True when this armour state protects this hitgroup (helmet covers the head; Kevlar covers chest, stomach and arms). */
export function isProtected(group: HitGroup, armour: Armour): boolean {
  const g = HITGROUPS.find((h) => h.key === group)!;
  if (!g.armour || armour === "none") return false;
  return g.armour === "kevlar" ? true : armour === "helmet";
}

/**
 * Health damage of one bullet (one pellet for shotguns): base × rangeModifier^(distance/500) × hitgroup multiplier,
 * × armour penetration when armour covers the hitgroup, rounded down. Assumes the target's armour does not run out
 * and no wall is in the way.
 */
export function hitDamage(w: Pick<Weapon, "damage" | "rangeModifier" | "headshotMultiplier" | "armorPenetration">, group: HitGroup, armour: Armour, distance = 0): number {
  const g = HITGROUPS.find((h) => h.key === group)!;
  let d = w.damage * Math.pow(w.rangeModifier, distance / 500) * g.mult(w);
  if (isProtected(group, armour)) d *= w.armorPenetration;
  return Math.floor(d + 1e-9);
}

/** Hits (bullets, or pellets for shotguns) needed to take `hp` health; null if a hit does no damage. */
export function hitsToKill(w: Parameters<typeof hitDamage>[0], group: HitGroup, armour: Armour, distance = 0, hp = 100): number | null {
  const d = hitDamage(w, group, armour, distance);
  return d > 0 ? Math.ceil(hp / d) : null;
}

/** Fastest possible kill time in ms if every shot lands: (shots - 1) × cycle time. Ignores accuracy, recoil and burst mode. */
export function minTimeToKillMs(w: Pick<Weapon, "cycleTime">, shots: number): number {
  return Math.round(Math.max(0, shots - 1) * w.cycleTime * 1000);
}

/**
 * Furthest distance (game units, whole units, capped at the weapon's range) at which one hit to `group` still does at
 * least `hp` damage; null if it never does. Not meaningful for shotguns (per-pellet damage).
 */
export function oneShotRange(w: Pick<Weapon, "damage" | "rangeModifier" | "headshotMultiplier" | "armorPenetration" | "range">, group: HitGroup, armour: Armour, hp = 100): number | null {
  if (hitDamage(w, group, armour, 0) < hp) return null;
  if (hitDamage(w, group, armour, w.range) >= hp) return w.range;
  let lo = 0, hi = w.range;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (hitDamage(w, group, armour, mid) >= hp) lo = mid; else hi = mid; }
  return lo;
}

/** Distances (game units) used for the kill tables, limited to the weapon's own range. */
export function tableDistances(w: Pick<Weapon, "range">): number[] {
  return [0, 500, 1000, 1500, 2500].filter((d) => d <= w.range);
}

export const isShotgun = (w: Pick<Weapon, "bullets">) => w.bullets > 1;

/** Short headline facts used in titles, descriptions and FAQs. */
export function headline(w: Weapon) {
  return {
    price: w.price,
    rpm: rpm(w),
    headArmoured: hitDamage(w, "head", "helmet"),
    headBare: hitDamage(w, "head", "none"),
    chestArmoured: hitDamage(w, "chest", "kevlar"),
    oneTapHelmet: !isShotgun(w) && hitDamage(w, "head", "helmet") >= 100,
    oneTapBare: !isShotgun(w) && hitDamage(w, "head", "none") >= 100,
  };
}

export function weaponSeo(w: Weapon): { title: string; description: string; path: string } {
  const h = headline(w);
  const dmg = isShotgun(w) ? `${w.damage} damage per pellet (${w.bullets} pellets)` : `${w.damage} base damage`;
  const price = w.price != null ? `$${w.price.toLocaleString("en-US")}` : "no price";
  return {
    title: `${w.name} CS2 Stats: Damage, Fire Rate & Kill Shots`,
    description: `CS2 ${w.name} stats from the game files: ${price}, ${dmg}, ${h.rpm} RPM, ${w.clipSize}-round magazine and shots to kill by hitbox and armour.`,
    path: `/weapons/${w.slug}`,
  };
}

/** Other weapons in the same category, by price. */
export function sameCategory(w: Weapon): Weapon[] {
  return WEAPONS.filter((x) => x.type === w.type);
}
