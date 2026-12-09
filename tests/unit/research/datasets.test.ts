import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import doppler from "@/tools/research/data/doppler.json";
import weapons from "@/tools/research/data/weapons.json";
import { BYMYKEL, GAMETRACKING } from "@/tools/research/versions";
import type { StickerDataset } from "@/tools/research/shared";

const stickers = JSON.parse(gunzipSync(readFileSync(path.resolve(process.cwd(), "src/tools/research/data/stickers.json.gz"))).toString("utf8")) as StickerDataset;
const docs = readFileSync(path.resolve(process.cwd(), "docs/DATA_SOURCES.md"), "utf8");

describe("vendored dataset versions", () => {
  it("version constants match the ByMykel snapshot files", () => {
    expect(stickers.source.commit).toBe(BYMYKEL.commit);
    expect(stickers.source.fetchedAt).toBe(BYMYKEL.fetchedAt);
    expect(stickers.rows.length).toBe(BYMYKEL.stickers);
    expect(doppler.source.commit).toBe(BYMYKEL.commit);
    expect(doppler.entries.length).toBe(BYMYKEL.dopplerEntries);
    expect(new Set(doppler.entries.map((e) => e.weapon)).size).toBe(BYMYKEL.dopplerWeapons);
  });
  it("version constants match the weapons table", () => {
    expect(weapons.source.commit).toBe(GAMETRACKING.commit);
    expect(weapons.source.build).toBe(GAMETRACKING.build);
    expect(weapons.source.buildDate).toBe(GAMETRACKING.buildDate);
    expect(weapons.weapons.length).toBe(GAMETRACKING.weapons);
  });
  it("docs/DATA_SOURCES.md records the same commits", () => {
    expect(docs).toContain(BYMYKEL.commit);
    expect(docs).toContain(GAMETRACKING.commit);
  });
});

describe("weapons table sanity (values from weapons.vdata)", () => {
  const by = Object.fromEntries(weapons.weapons.map((w) => [w.name, w]));
  it("contains every buyable gun once", () => {
    expect(new Set(weapons.weapons.map((w) => w.id)).size).toBe(weapons.weapons.length);
    for (const n of ["AK-47", "M4A4", "M4A1-S", "AWP", "Desert Eagle", "Glock-18", "USP-S", "MP9", "Nova", "Negev"]) expect(by[n], n).toBeDefined();
  });
  it("matches well-known game values", () => {
    expect(by["AK-47"]).toMatchObject({ damage: 36, armorRatio: 1.55, penetration: 2, rangeModifier: 0.98 });
    expect(by["AWP"]).toMatchObject({ damage: 115, penetration: 2.5 });
    expect(by["AK-47"].armorPenetration).toBeCloseTo(0.775, 10);
    for (const w of weapons.weapons) expect(w.armorPenetration).toBeCloseTo(Math.min(w.armorRatio / 2, 1), 12);
  });
});
