/**
 * CS2 buy-menu prices. Single source of truth for every tool in this group.
 *
 * Read on PRICES_VERIFIED_ON from m_nPrice in the game's shipped weapons.vdata
 * (mirrored by SteamDatabase/GameTracking-CS2) and cross-checked against Valve's release notes
 * for the most recent changes (M4A4 $2,900 and FAMAS $1,950 on 28 Jan 2025; MP7, MP5-SD and PP-Bizon
 * reduced by $100 on 21 Jan 2026; Incendiary $500 and M4A4 cut on 23 May 2024).
 * Valve changes prices in balance updates: re-verify against the source before relying on them.
 */
export const PRICES_VERIFIED_ON = "2026-12-06";
export const PRICES_SOURCE = {
  label: "weapons.vdata shipped with CS2: m_nPrice (SteamDatabase/GameTracking-CS2)",
  url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata",
} as const;

export type BuySide = "T" | "CT";
export type ItemKind = "pistol" | "smg" | "shotgun" | "rifle" | "sniper" | "mg" | "armor" | "kit" | "grenade" | "zeus";

export type Item = {
  /** Game class name, e.g. weapon_ak47. */
  id: string;
  name: string;
  kind: ItemKind;
  price: number;
  /** Which team can buy it. */
  sides: BuySide[];
};

const BOTH: BuySide[] = ["T", "CT"];
const T: BuySide[] = ["T"];
const CT: BuySide[] = ["CT"];

export const ITEMS: Item[] = [
  // Pistols
  { id: "weapon_glock", name: "Glock-18", kind: "pistol", price: 200, sides: T },
  { id: "weapon_hkp2000", name: "P2000", kind: "pistol", price: 200, sides: CT },
  { id: "weapon_usp_silencer", name: "USP-S", kind: "pistol", price: 200, sides: CT },
  { id: "weapon_p250", name: "P250", kind: "pistol", price: 300, sides: BOTH },
  { id: "weapon_elite", name: "Dual Berettas", kind: "pistol", price: 300, sides: BOTH },
  { id: "weapon_tec9", name: "Tec-9", kind: "pistol", price: 500, sides: T },
  { id: "weapon_fiveseven", name: "Five-SeveN", kind: "pistol", price: 500, sides: CT },
  { id: "weapon_cz75a", name: "CZ75-Auto", kind: "pistol", price: 500, sides: BOTH },
  { id: "weapon_revolver", name: "R8 Revolver", kind: "pistol", price: 600, sides: BOTH },
  { id: "weapon_deagle", name: "Desert Eagle", kind: "pistol", price: 700, sides: BOTH },
  // SMGs
  { id: "weapon_mac10", name: "MAC-10", kind: "smg", price: 1050, sides: T },
  { id: "weapon_mp9", name: "MP9", kind: "smg", price: 1250, sides: CT },
  { id: "weapon_ump45", name: "UMP-45", kind: "smg", price: 1200, sides: BOTH },
  { id: "weapon_bizon", name: "PP-Bizon", kind: "smg", price: 1300, sides: BOTH },
  { id: "weapon_mp7", name: "MP7", kind: "smg", price: 1400, sides: BOTH },
  { id: "weapon_mp5sd", name: "MP5-SD", kind: "smg", price: 1400, sides: BOTH },
  { id: "weapon_p90", name: "P90", kind: "smg", price: 2350, sides: BOTH },
  // Shotguns
  { id: "weapon_nova", name: "Nova", kind: "shotgun", price: 1050, sides: BOTH },
  { id: "weapon_sawedoff", name: "Sawed-Off", kind: "shotgun", price: 1100, sides: T },
  { id: "weapon_mag7", name: "MAG-7", kind: "shotgun", price: 1300, sides: CT },
  { id: "weapon_xm1014", name: "XM1014", kind: "shotgun", price: 2000, sides: BOTH },
  // Rifles
  { id: "weapon_galilar", name: "Galil AR", kind: "rifle", price: 1800, sides: T },
  { id: "weapon_famas", name: "FAMAS", kind: "rifle", price: 1950, sides: CT },
  { id: "weapon_ak47", name: "AK-47", kind: "rifle", price: 2700, sides: T },
  { id: "weapon_m4a1", name: "M4A4", kind: "rifle", price: 2900, sides: CT },
  { id: "weapon_m4a1_silencer", name: "M4A1-S", kind: "rifle", price: 2900, sides: CT },
  { id: "weapon_sg556", name: "SG 553", kind: "rifle", price: 3000, sides: T },
  { id: "weapon_aug", name: "AUG", kind: "rifle", price: 3300, sides: CT },
  // Sniper rifles
  { id: "weapon_ssg08", name: "SSG 08", kind: "sniper", price: 1700, sides: BOTH },
  { id: "weapon_awp", name: "AWP", kind: "sniper", price: 4750, sides: BOTH },
  { id: "weapon_g3sg1", name: "G3SG1", kind: "sniper", price: 5000, sides: T },
  { id: "weapon_scar20", name: "SCAR-20", kind: "sniper", price: 5000, sides: CT },
  // Machine guns
  { id: "weapon_negev", name: "Negev", kind: "mg", price: 1700, sides: BOTH },
  { id: "weapon_m249", name: "M249", kind: "mg", price: 5200, sides: BOTH },
  // Equipment
  { id: "item_kevlar", name: "Kevlar Vest", kind: "armor", price: 650, sides: BOTH },
  { id: "item_assaultsuit", name: "Kevlar + Helmet", kind: "armor", price: 1000, sides: BOTH },
  { id: "item_defuser", name: "Defuse Kit", kind: "kit", price: 400, sides: CT },
  { id: "weapon_taser", name: "Zeus x27", kind: "zeus", price: 200, sides: BOTH },
  // Grenades
  { id: "weapon_decoy", name: "Decoy Grenade", kind: "grenade", price: 50, sides: BOTH },
  { id: "weapon_flashbang", name: "Flashbang", kind: "grenade", price: 200, sides: BOTH },
  { id: "weapon_smokegrenade", name: "Smoke Grenade", kind: "grenade", price: 300, sides: BOTH },
  { id: "weapon_hegrenade", name: "HE Grenade", kind: "grenade", price: 300, sides: BOTH },
  { id: "weapon_molotov", name: "Molotov", kind: "grenade", price: 400, sides: T },
  { id: "weapon_incgrenade", name: "Incendiary Grenade", kind: "grenade", price: 500, sides: CT },
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export function getItem(id: string): Item | undefined {
  return BY_ID.get(id);
}

export function priceOf(id: string): number {
  const it = BY_ID.get(id);
  if (!it) throw new Error(`Unknown item: ${id}`);
  return it.price;
}

export function itemsFor(side: BuySide, kinds?: ItemKind[]): Item[] {
  return ITEMS.filter((i) => i.sides.includes(side) && (!kinds || kinds.includes(i.kind)));
}

/** gamemode_competitive.cfg: ammo_grenade_limit_total 4, ammo_grenade_limit_flashbang 2. */
export const GRENADE_LIMIT_TOTAL = 4;
export const GRENADE_LIMIT_FLASH = 2;
