/**
 * Minimal parser for Valve's KeyValues (KV1) text format, as used by CS2's scripts/items/items_game.txt, plus the
 * lookup of which team can buy each weapon. Used by scripts/refresh-weapon-vdata.ts and unit tests; never shipped to
 * the client.
 */

export type KV1 = { [k: string]: string | KV1 };

/** Parses KV1 text. Duplicate keys: objects are merged, the first scalar wins (items_game has a few repeats). */
export function parseKv1(text: string): KV1 {
  let i = 0;
  const n = text.length;
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(text[i])) i++;
      if (text.startsWith("//", i)) { while (i < n && text[i] !== "\n") i++; continue; }
      return;
    }
  };
  const token = (): string => {
    ws();
    if (text[i] === '"') {
      i++;
      let out = "";
      while (i < n && text[i] !== '"') { if (text[i] === "\\" && i + 1 < n) { out += text[i + 1]; i += 2; } else out += text[i++]; }
      if (text[i] !== '"') throw new Error("Unterminated string");
      i++;
      return out;
    }
    const m = /^[^\s{}"]+/.exec(text.slice(i, i + 256));
    if (!m) throw new Error(`Unexpected character at ${i}`);
    i += m[0].length;
    return m[0];
  };
  const obj = (top: boolean): KV1 => {
    const o: KV1 = {};
    for (;;) {
      ws();
      if (i >= n) { if (top) return o; throw new Error("Unterminated object"); }
      if (text[i] === "}") { if (top) throw new Error(`Unexpected } at ${i}`); i++; return o; }
      const key = token();
      ws();
      // Optional conditional like [$WIN32] after a key/value is ignored.
      if (text[i] === "{") {
        i++;
        const child = obj(false);
        const prev = o[key];
        o[key] = typeof prev === "object" ? { ...child, ...prev } : child;
      } else {
        const v = token();
        if (!(key in o)) o[key] = v;
      }
      ws();
      if (text[i] === "[") { const e = text.indexOf("]", i); i = e < 0 ? n : e + 1; }
    }
  };
  return obj(true);
}

const isObj = (v: unknown): v is KV1 => !!v && typeof v === "object";

export type Side = "t" | "ct";

/**
 * For each weapon class name (weapon_ak47 …): its item definition index and the teams in `used_by_classes`, resolved
 * through the item's prefab chain (`prefab` may list several space-separated prefabs; the item's own value wins).
 */
export function weaponItems(root: KV1): Map<string, { defIndex: number; sides: Side[] }> {
  const game = isObj(root.items_game) ? root.items_game : root;
  const prefabs = isObj(game.prefabs) ? game.prefabs : {};
  const items = isObj(game.items) ? game.items : {};
  const usedBy = (o: KV1, depth = 0): KV1 | null => {
    if (isObj(o.used_by_classes)) return o.used_by_classes;
    if (depth > 10 || typeof o.prefab !== "string") return null;
    for (const p of o.prefab.split(/\s+/)) { const pf = prefabs[p]; if (isObj(pf)) { const u = usedBy(pf, depth + 1); if (u) return u; } }
    return null;
  };
  const out = new Map<string, { defIndex: number; sides: Side[] }>();
  for (const [idx, it] of Object.entries(items)) {
    if (!isObj(it) || typeof it.name !== "string" || !it.name.startsWith("weapon_") || out.has(it.name)) continue;
    if (it.baseitem !== "1") continue;
    const u = usedBy(it);
    const sides: Side[] = [];
    if (u?.terrorists === "1") sides.push("t");
    if (u?.["counter-terrorists"] === "1") sides.push("ct");
    out.set(it.name, { defIndex: Number(idx), sides });
  }
  return out;
}
