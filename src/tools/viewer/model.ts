import { WEARS } from "../research/shared";

export type Paint = { paint: number; phase: string; images: string[]; byWear: number[] };
export type Finish = {
  name: string; slug: string; category: string; def: number; min: number; max: number;
  variants: Paint[]; souvenir: boolean;
};

export const ranges = [0, .07, .15, .38, .45, 1];
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export function wearIndex(value: number) {
  return WEARS.findIndex((_, i) => value < ranges[i + 1] || i === WEARS.length - 1);
}
// Some catalog ceilings coincide with the start of an unavailable grade.
export function sliderMax(item: Finish) {
  return item.max && item.variants[0].byWear[wearIndex(item.max)] < 0 ? +(item.max - .0001).toFixed(4) : item.max;
}
export function wearPoint(item: Finish, i: number) {
  return +((Math.max(item.min, ranges[i]) + Math.min(item.max, ranges[i+1])) / 2).toFixed(5);
}
export function imageOf(variant: Paint, value: number) {
  return variant.images[variant.byWear[wearIndex(value)]] ?? variant.images[0];
}
export function market(item: Finish, value: number) {
  const name = (item.souvenir ? "Souvenir " : "") + item.name + (item.max ? " (" + WEARS[wearIndex(value)] + ")" : "");
  return "https://steamcommunity.com/market/listings/730/" + encodeURIComponent(name);
}
export const canDecorate = (item: Finish) => ["Rifles","SMGs","Heavy","Pistols"].includes(item.category);
export function matchName(name: string, query: string) {
  const normalized = name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return query.toLowerCase().split(/\s+/).every(part => normalized.includes(part.replace(/[^\p{L}\p{N}]/gu,"")));
}

// CS2's embedded CEconItemPreviewDataBlock. Only cosmetic IDs from the catalog enter the game URI.
// There is no account, inventory access or network request. Wear uses the bits of an IEEE-754 float.
function uint(n: number) {
  const bytes: number[] = [];
  while (n >= 128) { bytes.push(128 | (n & 127)); n >>>= 7; }
  return [...bytes, n];
}
export function inspect(item: Finish, variant: Paint, value: number, seed: number, stickers: number[]) {
  const bits = new DataView(new ArrayBuffer(4));
  bits.setFloat32(0, clamp(value, item.min, sliderMax(item)));
  const data = [0,24,...uint(item.def),32,...uint(variant.paint),56,...uint(bits.getUint32(0)),64,...uint(clamp(Math.round(seed),0,1000))];
  if (canDecorate(item)) stickers.slice(0,5).forEach((id,slot) => {
    const entry = [8,slot,16,...uint(id)];
    data.push(98,entry.length,...entry);
  });
  let crc = -1;
  for (const b of data) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  crc = ~crc;
  const checksum = ((crc & 65535) ^ Math.imul(data.length - 1, crc)) >>> 0;
  const hex = data.map(b => b.toString(16).padStart(2,"0")).join("") + checksum.toString(16).padStart(8,"0");
  return "steam://rungame/730/76561202255233023/+csgo_econ_action_preview%20" + hex.toUpperCase();
}
