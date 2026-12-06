/**
 * CS2 crosshair share-code codec, console-command builder and preview geometry.
 *
 * Formats (independent re-implementation of the community-documented layouts, see
 * https://github.com/akiver/csgo-sharecode/blob/main/doc/code_layout.md):
 *
 *  - "cs2-v1"    CS + 44 chars, 32 bytes. Produced by CS2 since the 30 Sep 2026 update. Current.
 *  - "legacy-v4" CSGO-xxxxx-… 18 bytes, version byte 4 (23 Sep 2026).
 *  - "legacy-v3" CSGO-xxxxx-… 18 bytes, version byte 3 (22 Sep 2026).
 *  - "legacy-v1" CSGO-xxxxx-… 18 bytes, version byte 1 (CS:GO and CS2 before the Sep 2026 crosshair rework).
 *
 * Every container is one big integer in base 57, least significant character first, read back as
 * big-endian bytes. Byte 0 is a checksum: sum(bytes[1..]) mod 256.
 */
import { clamp, fmtNum } from "./cfg.logic";

export const SHARE_DICTIONARY = "ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789";
const BASE = BigInt(SHARE_DICTIONARY.length);

export type CrosshairFormat = "cs2-v1" | "legacy-v4" | "legacy-v3" | "legacy-v1";

/** Current CS2 crosshair (pixel units authored at `screenHeight`). Plain, serialisable state. */
export type Crosshair = {
  /** cl_crosshairstyle 0–9 */
  style: number;
  followRecoil: boolean;
  centerDot: boolean;
  tStyle: boolean;
  /** 0 none, 1 full, 2 half (top-left only) */
  outlineMode: number;
  red: number; green: number; blue: number; alpha: number;
  outlineRed: number; outlineGreen: number; outlineBlue: number; outlineAlpha: number;
  /** -3840…3840 px */
  gap: number;
  /** 0…255 px */
  length: number;
  /** 0…32 px */
  thickness: number;
  dynamicSpreadLimit: number;
  splitDistance: number;
  innerSplitAlpha: number;
  outerSplitAlpha: number;
  splitSizeRatio: number;
  /** Resolution height the pixel sizes were authored at (min 240). */
  screenHeight: number;
  /** cl_ironsight_dot_scale 0.1…2 */
  scopeDotScale: number;
  scopeDotUseCrosshairColor: boolean;
};

/** CS:GO-era crosshair (resolution-dependent units). Decode-only. */
export type LegacyV1Crosshair = {
  style: number; gap: number; length: number; thickness: number; outline: number; outlineEnabled: boolean;
  red: number; green: number; blue: number; alpha: number; alphaEnabled: boolean; color: number;
  centerDot: boolean; tStyle: boolean; followRecoil: boolean; deployedWeaponGap: boolean; fixedCrosshairGap: number;
  splitDistance: number; innerSplitAlpha: number; outerSplitAlpha: number; splitSizeRatio: number;
};

export type DecodeResult =
  | { ok: true; format: "cs2-v1" | "legacy-v4" | "legacy-v3"; crosshair: Crosshair; importableInGame: boolean }
  | { ok: true; format: "legacy-v1"; legacy: LegacyV1Crosshair; importableInGame: false }
  | { ok: false; error: string };

export const STYLE_NAMES: readonly string[] = [
  "Dynamic Cross", "Dynamic Circle", "Dynamic Cross (Legacy)", "Static Circle", "Static Cross",
  "Static Cross (Shot Feedback)", "Dot Only", "Dynamic Quad", "Static Square", "Static Quad",
];
export const OUTLINE_NAMES: readonly string[] = ["No outline", "Full outline", "Half outline"];

/** Values of a fresh CS2 config (convar defaults). */
export const DEFAULT_CROSSHAIR: Crosshair = {
  style: 7, followRecoil: true, centerDot: false, tStyle: false, outlineMode: 1,
  red: 0, green: 255, blue: 0, alpha: 255,
  outlineRed: 0, outlineGreen: 0, outlineBlue: 0, outlineAlpha: 255,
  gap: 4, length: 8, thickness: 2, dynamicSpreadLimit: 255,
  splitDistance: 3, innerSplitAlpha: 0, outerSplitAlpha: 1, splitSizeRatio: 1,
  screenHeight: 1080, scopeDotScale: 1, scopeDotUseCrosshairColor: false,
};

export const LIMITS = {
  style: [0, 9], outlineMode: [0, 2], colour: [0, 255], gap: [-3840, 3840], length: [0, 255], thickness: [0, 32],
  dynamicSpreadLimit: [0, 255], splitDistance: [0, 127], innerSplitAlpha: [0, 1], outerSplitAlpha: [0.3, 1],
  splitSizeRatio: [0, 1], screenHeight: [240, 65535], scopeDotScale: [0.1, 2],
} as const;

const int = (v: number, [min, max]: readonly [number, number]) => Math.round(clamp(v, min, max));
const step01 = (v: number, [min, max]: readonly [number, number]) => Math.round(clamp(v, min, max) * 100) / 100;

/** Clamp every field to what CS2 itself accepts. */
export function normalizeCrosshair(c: Crosshair): Crosshair {
  return {
    style: int(c.style, LIMITS.style), followRecoil: !!c.followRecoil, centerDot: !!c.centerDot, tStyle: !!c.tStyle,
    outlineMode: int(c.outlineMode, LIMITS.outlineMode),
    red: int(c.red, LIMITS.colour), green: int(c.green, LIMITS.colour), blue: int(c.blue, LIMITS.colour), alpha: int(c.alpha, LIMITS.colour),
    outlineRed: int(c.outlineRed, LIMITS.colour), outlineGreen: int(c.outlineGreen, LIMITS.colour),
    outlineBlue: int(c.outlineBlue, LIMITS.colour), outlineAlpha: int(c.outlineAlpha, LIMITS.colour),
    gap: int(c.gap, LIMITS.gap), length: int(c.length, LIMITS.length), thickness: int(c.thickness, LIMITS.thickness),
    dynamicSpreadLimit: int(c.dynamicSpreadLimit, LIMITS.dynamicSpreadLimit), splitDistance: int(c.splitDistance, LIMITS.splitDistance),
    innerSplitAlpha: step01(c.innerSplitAlpha, LIMITS.innerSplitAlpha), outerSplitAlpha: step01(c.outerSplitAlpha, LIMITS.outerSplitAlpha),
    splitSizeRatio: step01(c.splitSizeRatio, LIMITS.splitSizeRatio),
    screenHeight: int(c.screenHeight, LIMITS.screenHeight), scopeDotScale: step01(c.scopeDotScale, LIMITS.scopeDotScale),
    scopeDotUseCrosshairColor: !!c.scopeDotUseCrosshairColor,
  };
}

/* ------------------------------------------------------------------ container */

export function charsToBytes(chars: string, byteLength: number): number[] | null {
  let big = 0n;
  for (let i = chars.length - 1; i >= 0; i--) {
    const d = SHARE_DICTIONARY.indexOf(chars[i]);
    if (d < 0) return null;
    big = big * BASE + BigInt(d);
  }
  const hex = big.toString(16);
  if (hex.length > byteLength * 2) return null;
  const padded = hex.padStart(byteLength * 2, "0");
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 2) bytes.push(parseInt(padded.slice(i, i + 2), 16));
  return bytes;
}

export function bytesToChars(bytes: number[], charCount: number): string {
  let total = BigInt("0x" + bytes.map((b) => (b & 0xff).toString(16).padStart(2, "0")).join(""));
  let out = "";
  for (let i = 0; i < charCount; i++) {
    out += SHARE_DICTIONARY[Number(total % BASE)];
    total /= BASE;
  }
  return out;
}

export function checksumOf(bytes: number[]): number {
  let s = 0;
  for (let i = 1; i < bytes.length; i++) s += bytes[i];
  return s & 0xff;
}

const D = `[${SHARE_DICTIONARY}]`;
const RE_CS2 = new RegExp(`^CS(${D}{44})$`);
const RE_LEGACY = new RegExp(`^CSGO((?:-?${D}{5}){5})$`);

/** Which container a string uses, without validating the payload. */
export function detectContainer(code: string): "cs2" | "legacy" | null {
  const c = code.trim();
  if (RE_CS2.test(c)) return "cs2";
  if (RE_LEGACY.test(c)) return "legacy";
  return null;
}

/* ------------------------------------------------------------------ decode */

function decodeCs2V1(b: number[]): Crosshair | null {
  const screenHeight = b[2] | (b[3] << 8);
  if (screenHeight === 0) return null; // CS2 rejects it
  const bits = (b[18] | (b[19] << 8) | (b[20] << 16) | (b[21] << 24)) >>> 0;
  return {
    style: Math.min(b[4] & 0x1f, 9),
    followRecoil: (b[4] & 0x20) !== 0, centerDot: (b[4] & 0x40) !== 0, tStyle: (b[4] & 0x80) !== 0,
    outlineMode: Math.min(b[13] >>> 6, 2),
    red: b[5], green: b[6], blue: b[7], alpha: b[8],
    outlineRed: b[9], outlineGreen: b[10], outlineBlue: b[11], outlineAlpha: b[12],
    gap: clamp(((b[14] | (b[15] << 8)) << 16) >> 16, -3840, 3840),
    length: b[16], thickness: Math.min(b[13] & 0x3f, 32), dynamicSpreadLimit: b[17],
    splitDistance: bits & 0x7f,
    innerSplitAlpha: Math.min((bits >>> 7) & 0x7f, 100) / 100,
    outerSplitAlpha: (Math.min((bits >>> 14) & 0x7f, 70) + 30) / 100,
    splitSizeRatio: Math.min((bits >>> 21) & 0x7f, 100) / 100,
    screenHeight: Math.max(screenHeight, 240),
    scopeDotScale: Math.min((b[22] + 10) / 100, 2),
    scopeDotUseCrosshairColor: ((bits >>> 28) & 1) === 1,
  };
}

/** legacy-v3 / legacy-v4 share one pixel layout; they differ only in how the outline is stored. */
function decodeLegacyPixel(b: number[], version: 3 | 4): Crosshair {
  const bits = (b[10] | (b[11] << 8) | (b[12] << 16) | (b[13] << 24)) >>> 0;
  return {
    style: b[2] & 0x0f,
    followRecoil: (b[2] & 0x10) !== 0, centerDot: (b[2] & 0x40) !== 0, tStyle: (b[2] & 0x80) !== 0,
    outlineMode: version === 3 ? ((b[2] & 0x20) !== 0 ? 1 : 0) : Math.min((b[13] >> 4) & 3, 2),
    red: b[3], green: b[4], blue: b[5], alpha: b[6],
    outlineRed: 0, outlineGreen: 0, outlineBlue: 0, outlineAlpha: 255,
    gap: b[7], length: b[8], dynamicSpreadLimit: b[9],
    splitDistance: bits & 0x7f,
    innerSplitAlpha: ((bits >>> 7) & 0x1f) / 20,
    outerSplitAlpha: (((bits >>> 12) & 0x0f) + 6) / 20,
    splitSizeRatio: ((bits >>> 16) & 0x7f) / 100,
    thickness: (bits >>> 23) & 0x1f,
    screenHeight: b[14] | (b[15] << 8),
    scopeDotScale: 1, scopeDotUseCrosshairColor: false,
  };
}

const int8 = (n: number) => (n << 24) >> 24;

function decodeLegacyV1(b: number[]): LegacyV1Crosshair {
  return {
    gap: int8(b[2]) / 10, outline: b[3] / 2,
    red: b[4], green: b[5], blue: b[6], alpha: b[7],
    splitDistance: b[8] & 7, followRecoil: (b[8] & 0x80) !== 0,
    fixedCrosshairGap: int8(b[9]) / 10,
    color: b[10] & 7, outlineEnabled: (b[10] & 8) !== 0, innerSplitAlpha: (b[10] >> 4) / 10,
    outerSplitAlpha: (b[11] & 0x0f) / 10, splitSizeRatio: (b[11] >> 4) / 10,
    thickness: b[12] / 10,
    style: (b[13] & 0x0f) >> 1,
    centerDot: (b[13] & 0x10) !== 0, deployedWeaponGap: (b[13] & 0x20) !== 0,
    alphaEnabled: (b[13] & 0x40) !== 0, tStyle: (b[13] & 0x80) !== 0,
    length: b[14] / 10,
  };
}

/** Decode any crosshair share code. Never throws. */
export function decodeShareCode(input: string): DecodeResult {
  const code = input.trim();
  if (!code) return { ok: false, error: "Paste a crosshair share code." };
  const cs2 = RE_CS2.exec(code);
  if (cs2) {
    const bytes = charsToBytes(cs2[1], 32);
    if (!bytes) return { ok: false, error: "That code is too large to be a crosshair code." };
    if (bytes[0] !== checksumOf(bytes)) return { ok: false, error: "Checksum mismatch: at least one character of the code is wrong." };
    if (bytes[1] !== 1) return { ok: false, error: `Unknown CS2 crosshair code version ${bytes[1]}. This tool supports version 1.` };
    const crosshair = decodeCs2V1(bytes);
    if (!crosshair) return { ok: false, error: "The code stores a screen height of 0, which CS2 rejects." };
    return { ok: true, format: "cs2-v1", crosshair, importableInGame: true };
  }
  const legacy = RE_LEGACY.exec(code);
  if (legacy) {
    const bytes = charsToBytes(legacy[1].replace(/-/g, ""), 18);
    if (!bytes) return { ok: false, error: "That code is too large to be a crosshair code." };
    if (bytes[0] !== checksumOf(bytes)) {
      return { ok: false, error: "Checksum mismatch. Either a character is wrong or this is a match share code, which uses the same CSGO- shape." };
    }
    if (bytes[1] === 1) return { ok: true, format: "legacy-v1", legacy: decodeLegacyV1(bytes), importableInGame: false };
    if (bytes[1] === 3) return { ok: true, format: "legacy-v3", crosshair: decodeLegacyPixel(bytes, 3), importableInGame: false };
    if (bytes[1] === 4) return { ok: true, format: "legacy-v4", crosshair: decodeLegacyPixel(bytes, 4), importableInGame: false };
    return { ok: false, error: `Unknown legacy crosshair code version ${bytes[1]}.` };
  }
  if (/^CSGO/i.test(code)) return { ok: false, error: "A legacy code looks like CSGO-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX (five groups of five characters)." };
  if (/^CS/i.test(code)) return { ok: false, error: "A CS2 crosshair code is the letters CS followed by exactly 44 characters, with no dashes. Check for missing or extra characters." };
  return { ok: false, error: "Not a crosshair share code. Current CS2 codes start with CS; older ones start with CSGO-." };
}

/* ------------------------------------------------------------------ encode */

/** Encode to the current CS2 share-code format (cs2-v1). Input is clamped first. */
export function encodeShareCode(input: Crosshair): string {
  const c = normalizeCrosshair(input);
  const bits =
    (c.splitDistance |
      (Math.round(c.innerSplitAlpha * 100) << 7) |
      ((Math.round(c.outerSplitAlpha * 100) - 30) << 14) |
      (Math.round(c.splitSizeRatio * 100) << 21) |
      (Number(c.scopeDotUseCrosshairColor) << 28)) >>> 0;
  const b = new Array<number>(32).fill(0);
  b[1] = 1;
  b[2] = c.screenHeight & 0xff;
  b[3] = c.screenHeight >> 8;
  b[4] = c.style | (Number(c.followRecoil) << 5) | (Number(c.centerDot) << 6) | (Number(c.tStyle) << 7);
  b[5] = c.red; b[6] = c.green; b[7] = c.blue; b[8] = c.alpha;
  b[9] = c.outlineRed; b[10] = c.outlineGreen; b[11] = c.outlineBlue; b[12] = c.outlineAlpha;
  b[13] = c.thickness | (c.outlineMode << 6);
  b[14] = c.gap & 0xff;
  b[15] = (c.gap >> 8) & 0xff;
  b[16] = c.length;
  b[17] = c.dynamicSpreadLimit;
  b[18] = bits & 0xff; b[19] = (bits >>> 8) & 0xff; b[20] = (bits >>> 16) & 0xff; b[21] = (bits >>> 24) & 0xff;
  b[22] = Math.round(c.scopeDotScale * 100) - 10;
  b[0] = checksumOf(b);
  return "CS" + bytesToChars(b, 44);
}

/* ------------------------------------------------------------------ console commands */

/** Console commands for the current (post Sep 2026) crosshair system, one per line. */
export function crosshairCommands(input: Crosshair): string[] {
  const c = normalizeCrosshair(input);
  const b = (v: boolean) => (v ? "1" : "0");
  return [
    `cl_crosshairstyle ${c.style}`,
    `cl_crosshair_screen_height ${c.screenHeight}`,
    `cl_crosshair_length ${c.length}`,
    `cl_crosshair_thickness ${c.thickness}`,
    `cl_crosshair_gap ${c.gap}`,
    `cl_crosshairdot ${b(c.centerDot)}`,
    `cl_crosshair_t ${b(c.tStyle)}`,
    `cl_crosshair_recoil ${b(c.followRecoil)}`,
    `cl_crosshair_drawoutline ${c.outlineMode}`,
    `cl_crosshairoutline_r ${c.outlineRed}`,
    `cl_crosshairoutline_g ${c.outlineGreen}`,
    `cl_crosshairoutline_b ${c.outlineBlue}`,
    `cl_crosshairoutline_a ${c.outlineAlpha}`,
    `cl_crosshaircolor_r ${c.red}`,
    `cl_crosshaircolor_g ${c.green}`,
    `cl_crosshaircolor_b ${c.blue}`,
    `cl_crosshaircolor_a ${c.alpha}`,
    `cl_crosshair_dynamic_spread_limit ${c.dynamicSpreadLimit}`,
    `cl_crosshair_dynamic_splitdist ${c.splitDistance}`,
    `cl_crosshair_dynamic_splitalpha_innermod ${fmtNum(c.innerSplitAlpha, 2)}`,
    `cl_crosshair_dynamic_splitalpha_outermod ${fmtNum(c.outerSplitAlpha, 2)}`,
    `cl_crosshair_dynamic_maxdist_splitratio ${fmtNum(c.splitSizeRatio, 2)}`,
    `cl_ironsight_dot_scale ${fmtNum(c.scopeDotScale, 2)}`,
    `cl_ironsight_usecrosshaircolor ${b(c.scopeDotUseCrosshairColor)}`,
  ];
}

/** The CS:GO-era commands a legacy-v1 code maps to. Several of these no longer exist in CS2. */
export function legacyV1Commands(l: LegacyV1Crosshair): string[] {
  const b = (v: boolean) => (v ? "1" : "0");
  return [
    `cl_crosshairstyle ${l.style}`, `cl_crosshairsize ${fmtNum(l.length, 1)}`, `cl_crosshairthickness ${fmtNum(l.thickness, 1)}`,
    `cl_crosshairgap ${fmtNum(l.gap, 1)}`, `cl_crosshairdot ${b(l.centerDot)}`, `cl_crosshair_t ${b(l.tStyle)}`,
    `cl_crosshair_drawoutline ${b(l.outlineEnabled)}`, `cl_crosshair_outlinethickness ${fmtNum(l.outline, 1)}`,
    `cl_crosshaircolor ${l.color}`, `cl_crosshaircolor_r ${l.red}`, `cl_crosshaircolor_g ${l.green}`, `cl_crosshaircolor_b ${l.blue}`,
    `cl_crosshairusealpha ${b(l.alphaEnabled)}`, `cl_crosshairalpha ${l.alpha}`,
    `cl_crosshair_recoil ${b(l.followRecoil)}`, `cl_crosshairgap_useweaponvalue ${b(l.deployedWeaponGap)}`,
    `cl_fixedcrosshairgap ${fmtNum(l.fixedCrosshairGap, 1)}`, `cl_crosshair_dynamic_splitdist ${l.splitDistance}`,
    `cl_crosshair_dynamic_splitalpha_innermod ${fmtNum(l.innerSplitAlpha, 1)}`,
    `cl_crosshair_dynamic_splitalpha_outermod ${fmtNum(l.outerSplitAlpha, 1)}`,
    `cl_crosshair_dynamic_maxdist_splitratio ${fmtNum(l.splitSizeRatio, 1)}`,
  ];
}

/** Human-readable settings table for the decoder. */
export function describeCrosshair(c: Crosshair): { label: string; value: string; cvar: string }[] {
  const yn = (v: boolean) => (v ? "On" : "Off");
  return [
    { label: "Style", value: `${c.style} · ${STYLE_NAMES[c.style] ?? "Unknown"}`, cvar: "cl_crosshairstyle" },
    { label: "Length", value: `${c.length} px`, cvar: "cl_crosshair_length" },
    { label: "Thickness", value: `${c.thickness} px`, cvar: "cl_crosshair_thickness" },
    { label: "Gap", value: `${c.gap} px`, cvar: "cl_crosshair_gap" },
    { label: "Authored at screen height", value: `${c.screenHeight} px`, cvar: "cl_crosshair_screen_height" },
    { label: "Centre dot", value: yn(c.centerDot), cvar: "cl_crosshairdot" },
    { label: "T-style (no top bar)", value: yn(c.tStyle), cvar: "cl_crosshair_t" },
    { label: "Follow recoil", value: yn(c.followRecoil), cvar: "cl_crosshair_recoil" },
    { label: "Colour (R, G, B)", value: `${c.red}, ${c.green}, ${c.blue}`, cvar: "cl_crosshaircolor_r / _g / _b" },
    { label: "Opacity", value: `${c.alpha} / 255`, cvar: "cl_crosshaircolor_a" },
    { label: "Outline", value: OUTLINE_NAMES[c.outlineMode] ?? "Unknown", cvar: "cl_crosshair_drawoutline" },
    { label: "Outline colour (R, G, B, A)", value: `${c.outlineRed}, ${c.outlineGreen}, ${c.outlineBlue}, ${c.outlineAlpha}`, cvar: "cl_crosshairoutline_r / _g / _b / _a" },
    { label: "Dynamic spread limit", value: String(c.dynamicSpreadLimit), cvar: "cl_crosshair_dynamic_spread_limit" },
    { label: "Split distance (style 2)", value: String(c.splitDistance), cvar: "cl_crosshair_dynamic_splitdist" },
    { label: "Inner split alpha (style 2)", value: fmtNum(c.innerSplitAlpha, 2), cvar: "cl_crosshair_dynamic_splitalpha_innermod" },
    { label: "Outer split alpha (style 2)", value: fmtNum(c.outerSplitAlpha, 2), cvar: "cl_crosshair_dynamic_splitalpha_outermod" },
    { label: "Split size ratio (style 2)", value: fmtNum(c.splitSizeRatio, 2), cvar: "cl_crosshair_dynamic_maxdist_splitratio" },
    { label: "Scope dot scale", value: fmtNum(c.scopeDotScale, 2), cvar: "cl_ironsight_dot_scale" },
    { label: "Scope dot uses crosshair colour", value: yn(c.scopeDotUseCrosshairColor), cvar: "cl_ironsight_usecrosshaircolor" },
  ];
}

/* ------------------------------------------------------------------ preview geometry */

export type PreviewRect = { x: number; y: number; w: number; h: number; role: "fill" | "outline" };
export type PreviewArc = { r: number; from: number; to: number; width: number };
export type PreviewGeometry = {
  rects: PreviewRect[];
  arcs: PreviewArc[];
  /** Half-extent in authored pixels that contains every shape. */
  extent: number;
  /** True when the shape is a schematic stand-in rather than a pixel-faithful rendering. */
  schematic: boolean;
};

const CROSS_STYLES = new Set([0, 2, 4, 5]);

/**
 * Resting-state geometry in authored pixels, centred on (0, 0).
 * Cross styles follow Valve's published definition (thickness, bar length and gap in pixels).
 * Circle, quad and square styles are drawn as labelled schematics: Valve has not published their exact geometry.
 */
export function previewGeometry(input: Crosshair): PreviewGeometry {
  const c = normalizeCrosshair(input);
  const t = Math.max(1, c.thickness);
  const half = t / 2;
  const fills: PreviewRect[] = [];
  const arcs: PreviewArc[] = [];
  const g = Math.max(0, c.gap);
  let extent = half + 2;
  let schematic = false;

  if (CROSS_STYLES.has(c.style)) {
    if (c.length > 0) {
      fills.push({ x: g, y: -half, w: c.length, h: t, role: "fill" });
      fills.push({ x: -g - c.length, y: -half, w: c.length, h: t, role: "fill" });
      fills.push({ x: -half, y: g, w: t, h: c.length, role: "fill" });
      if (!c.tStyle) fills.push({ x: -half, y: -g - c.length, w: t, h: c.length, role: "fill" });
      extent = g + c.length + 2;
    }
  } else if (c.style === 8) {
    schematic = true;
    const s = Math.max(g, half + 1);
    fills.push({ x: -s, y: -s, w: 2 * s, h: t, role: "fill" }, { x: -s, y: s - t, w: 2 * s, h: t, role: "fill" });
    fills.push({ x: -s, y: -s + t, w: t, h: 2 * s - 2 * t, role: "fill" }, { x: s - t, y: -s + t, w: t, h: 2 * s - 2 * t, role: "fill" });
    extent = s + 2;
  } else if (c.style !== 6) {
    schematic = true;
    const r = Math.max(g + half, t);
    if (c.style === 1 || c.style === 3) arcs.push({ r, from: 0, to: 360, width: t });
    else for (let q = 0; q < 4; q++) arcs.push({ r, from: q * 90 + 12, to: q * 90 + 78, width: t });
    extent = r + half + 2;
  }
  if (c.centerDot || c.style === 6) fills.push({ x: -half, y: -half, w: t, h: t, role: "fill" });

  const outlines: PreviewRect[] = [];
  if (c.outlineMode > 0) {
    for (const f of fills) {
      if (c.outlineMode === 1) outlines.push({ x: f.x - 1, y: f.y - 1, w: f.w + 2, h: f.h + 2, role: "outline" });
      else outlines.push({ x: f.x - 1, y: f.y - 1, w: f.w + 1, h: f.h + 1, role: "outline" });
    }
    extent += 1;
  }
  return { rects: [...outlines, ...fills], arcs, extent, schematic };
}

/** Valve's stated rule: pixel sizes rescale in proportion to the display height. */
export function scaleForHeight(valuePx: number, authoredHeight: number, displayHeight: number): number {
  if (authoredHeight <= 0) return valuePx;
  return Math.round((valuePx * displayHeight) / authoredHeight);
}

export const COLOUR_PRESETS: { name: string; rgb: [number, number, number] }[] = [
  { name: "Green", rgb: [0, 255, 0] }, { name: "Cyan", rgb: [0, 255, 255] }, { name: "Yellow", rgb: [255, 255, 0] },
  { name: "Magenta", rgb: [255, 0, 255] }, { name: "Red", rgb: [255, 0, 0] }, { name: "White", rgb: [255, 255, 255] },
  { name: "Electric blue", rgb: [66, 141, 255] }, { name: "Orange", rgb: [255, 150, 0] },
];

export function toHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => int(v, LIMITS.colour).toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
