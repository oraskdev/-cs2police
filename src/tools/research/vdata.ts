/**
 * Minimal parser for Valve's KeyValues3 text format, as used by CS2's scripts/weapons.vdata, plus the extraction of
 * the ballistic fields we publish. Used by scripts/refresh-weapon-vdata.ts and unit tests; never shipped to the client.
 */

export type KV3 = string | number | boolean | null | KV3[] | { [k: string]: KV3 };

export function parseKv3(text: string): KV3 {
  let i = 0;
  const src = text.replace(/^\s*<!--[\s\S]*?-->/, "");
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s|,/.test(src[i])) i++;
      if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (src.startsWith("/*", i)) { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; continue; }
      return;
    }
  };
  const str = (): string => {
    if (src.startsWith('"""', i)) { const e = src.indexOf('"""', i + 3); if (e < 0) throw new Error("Unterminated multi-line string"); const s = src.slice(i + 3, e); i = e + 3; return s; }
    i++;
    let out = "";
    while (i < src.length && src[i] !== '"') { if (src[i] === "\\" && i + 1 < src.length) { out += src[i + 1]; i += 2; } else out += src[i++]; }
    if (src[i] !== '"') throw new Error("Unterminated string");
    i++;
    return out;
  };
  const value = (): KV3 => {
    ws();
    const c = src[i];
    if (c === "{") {
      i++;
      const obj: { [k: string]: KV3 } = {};
      for (;;) {
        ws();
        if (src[i] === "}") { i++; return obj; }
        if (i >= src.length) throw new Error("Unterminated object");
        const key = src[i] === '"' ? str() : (/^[A-Za-z0-9_.]+/.exec(src.slice(i, i + 256)) ?? [""])[0];
        if (!key) throw new Error(`Bad key at ${i}`);
        if (src[i] !== '"') i += key.length;
        ws();
        if (src[i] !== "=") throw new Error(`Expected = after ${key} at ${i}`);
        i++;
        obj[key] = value();
      }
    }
    if (c === "[") {
      i++;
      const arr: KV3[] = [];
      for (;;) { ws(); if (src[i] === "]") { i++; return arr; } if (i >= src.length) throw new Error("Unterminated array"); arr.push(value()); }
    }
    if (c === '"') return str();
    // typed string, e.g. resource_name:"path" or soundevent:"name"
    const typed = /^[a-z_]+:(?=")/.exec(src.slice(i, i + 64));
    if (typed) { i += typed[0].length; return str(); }
    const tok = (/^[^\s,\]}]+/.exec(src.slice(i)) ?? [""])[0];
    if (!tok) throw new Error(`Unexpected character at ${i}`);
    i += tok.length;
    if (tok === "true") return true;
    if (tok === "false") return false;
    if (tok === "null") return null;
    const n = Number(tok);
    if (Number.isFinite(n)) return n;
    return tok;
  };
  const v = value();
  ws();
  if (i < src.length) throw new Error(`Trailing content at ${i}`);
  return v;
}

type Obj = { [k: string]: KV3 };
const isObj = (v: KV3 | undefined): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Resolves an entry's `_base` chain (child values win). */
export function resolveEntry(root: Obj, name: string, depth = 0): Obj {
  const e = root[name];
  if (!isObj(e)) throw new Error(`No entry ${name}`);
  if (depth > 10) throw new Error("Base chain too deep");
  const base = typeof e._base === "string" && e._base in root ? resolveEntry(root, e._base, depth + 1) : {};
  return { ...base, ...e };
}

export type WeaponStats = {
  id: string;
  type: string;
  damage: number;
  armorRatio: number;
  /** Share of damage that goes through Kevlar: min(armorRatio / 2, 1). */
  armorPenetration: number;
  penetration: number;
  range: number;
  rangeModifier: number;
  headshotMultiplier: number;
  bullets: number;
  price: number | null;
};

const GUN_TYPES = new Set(["WEAPONTYPE_PISTOL", "WEAPONTYPE_SUBMACHINEGUN", "WEAPONTYPE_RIFLE", "WEAPONTYPE_SHOTGUN", "WEAPONTYPE_SNIPER_RIFLE", "WEAPONTYPE_MACHINEGUN", "WEAPONTYPE_TASER"]);
const num = (v: KV3 | undefined, field: string, id: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${id}: ${field} missing or not a number`);
  return v;
};

/** Extracts every firearm (and the Zeus) from a parsed weapons.vdata root. */
export function extractWeapons(root: KV3): WeaponStats[] {
  if (!isObj(root)) throw new Error("vdata root is not an object");
  const out: WeaponStats[] = [];
  for (const name of Object.keys(root)) {
    if (!name.startsWith("weapon_") || !isObj(root[name])) continue;
    const e = resolveEntry(root, name);
    const type = typeof e.m_WeaponType === "string" ? e.m_WeaponType : "";
    if (!GUN_TYPES.has(type)) continue;
    const armorRatio = num(e.m_flArmorRatio, "m_flArmorRatio", name);
    out.push({
      id: typeof e.m_szName === "string" ? e.m_szName : name,
      type: type.replace("WEAPONTYPE_", "").toLowerCase(),
      damage: num(e.m_nDamage, "m_nDamage", name),
      armorRatio,
      armorPenetration: Math.min(armorRatio / 2, 1),
      penetration: num(e.m_flPenetration, "m_flPenetration", name),
      range: num(e.m_flRange, "m_flRange", name),
      rangeModifier: num(e.m_flRangeModifier, "m_flRangeModifier", name),
      headshotMultiplier: num(e.m_flHeadshotMultiplier, "m_flHeadshotMultiplier", name),
      bullets: num(e.m_nNumBullets, "m_nNumBullets", name),
      price: typeof e.m_nPrice === "number" ? e.m_nPrice : null,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Damage left after travelling `units` in open air (no wall): damage × rangeModifier^(units / 500). */
export function damageAtRange(w: Pick<WeaponStats, "damage" | "rangeModifier">, units: number): number {
  return w.damage * Math.pow(w.rangeModifier, units / 500);
}

