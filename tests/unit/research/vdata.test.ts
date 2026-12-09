import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { damageAtRange, extractWeapons, parseKv3, resolveEntry } from "@/tools/research/vdata";

// Excerpt of the real CS2 scripts/weapons.vdata (rifle prefab, AK-47, default knife), build 1.42.0.1.
const SAMPLE = readFileSync(path.resolve(__dirname, "../../fixtures/research/weapons.sample.vdata"), "utf8");

describe("KV3 parser", () => {
  it("parses objects, arrays, numbers, booleans, typed strings and comments", () => {
    const v = parseKv3(`<!-- kv3 header -->\n{ a = 1 b = [ 1.5, -2.0 ] c = true d = "x \\"y\\"" e = resource_name:"path/to.vmdl" // note\n f = { g = null } h = """multi\nline""" }`);
    expect(v).toEqual({ a: 1, b: [1.5, -2], c: true, d: 'x "y"', e: "path/to.vmdl", f: { g: null }, h: "multi\nline" });
  });
  it("rejects malformed input", () => {
    expect(() => parseKv3("{ a = ")).toThrow();
    expect(() => parseKv3("{ a 1 }")).toThrow();
    expect(() => parseKv3('{ a = "x }')).toThrow();
    expect(() => parseKv3("{ a = 1 } junk")).toThrow();
  });
  it("parses the real weapons.vdata excerpt", () => {
    const root = parseKv3(SAMPLE) as Record<string, unknown>;
    expect(Object.keys(root)).toEqual(["generic_data_type", "rifle", "weapon_ak47", "weapon_knife"]);
  });
});

describe("weapon extraction", () => {
  const root = parseKv3(SAMPLE);
  it("reads the AK-47's values from the game file", () => {
    const ws = extractWeapons(root);
    expect(ws.map((w) => w.id)).toEqual(["weapon_ak47"]); // the knife is not a firearm
    expect(ws[0]).toMatchObject({ type: "rifle", damage: 36, armorRatio: 1.55, armorPenetration: 0.775, penetration: 2, range: 8192, rangeModifier: 0.98, headshotMultiplier: 4, bullets: 1, price: 2700 });
  });
  it("follows _base chains with child values winning", () => {
    const r = { base: { a: 1, b: 2 }, mid: { _base: "base", b: 3 }, leaf: { _base: "mid", c: 4 } };
    expect(resolveEntry(r, "leaf")).toMatchObject({ a: 1, b: 3, c: 4 });
  });
  it("fails loudly when a required field is missing", () => {
    expect(() => extractWeapons({ weapon_x: { m_WeaponType: "WEAPONTYPE_RIFLE", m_flArmorRatio: 1 } })).toThrow(/m_nDamage/);
  });
});

describe("range falloff", () => {
  it("applies damage × modifier^(distance / 500)", () => {
    expect(damageAtRange({ damage: 36, rangeModifier: 0.98 }, 0)).toBe(36);
    expect(damageAtRange({ damage: 36, rangeModifier: 0.98 }, 1000)).toBeCloseTo(34.5744, 4);
    expect(damageAtRange({ damage: 27, rangeModifier: 0.8 }, 1000)).toBeCloseTo(17.28, 6);
    expect(damageAtRange({ damage: 115, rangeModifier: 0.99 }, 500)).toBeCloseTo(113.85, 6);
  });
});
