import { describe, expect, it } from "vitest";
import {
  ALL_KEYS, BIND_ACTIONS, BUY_ITEMS, BUY_PRESET, DEFAULT_BINDS, NUMPAD_KEYS, actionById, buildBinds, buildBuyBinds, buyCommand,
  countRestrictedInputs, isDisallowedBind, isKnownKey,
} from "@/tools/config/keybinds.logic";

describe("key binds", () => {
  it("has unique keys and actions, and defaults that reference real ones", () => {
    expect(new Set(ALL_KEYS.map((k) => k.id)).size).toBe(ALL_KEYS.length);
    expect(new Set(BIND_ACTIONS.map((a) => a.id)).size).toBe(BIND_ACTIONS.length);
    for (const [k, a] of Object.entries(DEFAULT_BINDS)) { expect(isKnownKey(k)).toBe(true); expect(actionById(a)).toBeDefined(); }
  });
  it("never offers an action Valve's multi-input rule would ignore", () => {
    for (const a of BIND_ACTIONS) expect(isDisallowedBind(a.command)).toBe(false);
    expect(BIND_ACTIONS.some((a) => /jump.*attack|-attack|alias/i.test(a.command))).toBe(false);
  });
  it("detects disallowed multi-input binds", () => {
    expect(countRestrictedInputs("+jump; -attack")).toBe(2);
    expect(isDisallowedBind("+jump;-attack;-jump")).toBe(true);
    expect(isDisallowedBind("+forward; +left")).toBe(true);
    expect(isDisallowedBind("+jump")).toBe(false);
    expect(isDisallowedBind("buy ak47; buy vesthelm")).toBe(false);
    expect(isDisallowedBind("slot8; +attack")).toBe(false);
  });
  it("builds CS2's default layout", () => {
    const { lines, warnings } = buildBinds(DEFAULT_BINDS);
    expect(lines).toContain('bind "w" "+forward"');
    expect(lines).toContain('bind "a" "+left"');
    expect(lines).toContain('bind "SHIFT" "+sprint"');
    expect(lines).toContain('bind "0" "slot10"');
    expect(lines).toContain('bind "MWHEELDOWN" "invnext"');
    expect(lines).toHaveLength(Object.keys(DEFAULT_BINDS).length);
    expect(warnings).toEqual([]);
  });
  it("warns about missing essentials, practice binds and console on mouse1", () => {
    const r = buildBinds({ MOUSE1: "console", n: "noclip", zz: "jump" });
    expect(r.lines).toEqual(['bind "n" "noclip"']);
    expect(r.warnings.join(" ")).toMatch(/MOUSE1/);
    expect(r.warnings.join(" ")).toMatch(/sv_cheats 1/);
    expect(r.warnings.filter((w) => w.startsWith("No key")).length).toBe(5);
  });
});

describe("buy binds", () => {
  it("uses unique, well-formed buy names", () => {
    expect(new Set(BUY_ITEMS.map((i) => i.id)).size).toBe(BUY_ITEMS.length);
    for (const i of BUY_ITEMS) expect(i.id).toMatch(/^[a-z0-9_]+$/);
    for (const id of ["ak47", "m4a1", "m4a1_silencer", "galilar", "sg556", "hkp2000", "usp_silencer", "mp5sd", "vesthelm", "defuser", "incgrenade", "smokegrenade", "taser"]) {
      expect(BUY_ITEMS.some((i) => i.id === id)).toBe(true);
    }
  });
  it("builds chained buy commands, ignoring unknown items", () => {
    expect(buyCommand(["ak47", "m4a1", "weapon_fake; quit"])).toBe("buy ak47; buy m4a1");
    expect(buyCommand([])).toBe("");
    expect(buyCommand(Array(20).fill("flashbang")).split(";")).toHaveLength(6);
  });
  it("outputs bind lines in keypad order", () => {
    const lines = buildBuyBinds(BUY_PRESET);
    expect(lines).toContain('bind "KP_HOME" "buy ak47; buy m4a1; buy m4a1_silencer"');
    expect(lines).toContain('bind "KP_INS" "buy molotov; buy incgrenade"');
    expect(lines).toHaveLength(Object.keys(BUY_PRESET).length);
    expect(buildBuyBinds({ KP_END: [], F5: ["awp"], bogus: ["awp"] })).toEqual(['bind "F5" "buy awp"']);
    expect(NUMPAD_KEYS).toHaveLength(16);
  });
});
