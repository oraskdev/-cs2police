import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import vendored from "@/tools/research/data/doppler.json";
import { buildDopplerDataset, validateDopplerDataset, type DopplerDataset } from "@/tools/research/bymykel";
import { indexTable, parsePaintIndex, phaseByIndex, phasesFor, weaponsWith } from "@/tools/research/doppler.logic";

const fx = (f: string) => JSON.parse(readFileSync(path.resolve(__dirname, "../../fixtures/research", f), "utf8"));
const data = vendored as DopplerDataset;
const SHA = "2e0a0ccb7f92aeb227d618b6648e983b6defc4cd";

describe("paint index input", () => {
  it("accepts bare numbers and labelled lines", () => {
    expect(parsePaintIndex("418")).toBe(418);
    expect(parsePaintIndex(" #415 ")).toBe(415);
    expect(parsePaintIndex("Paint index: 419")).toBe(419);
    expect(parsePaintIndex("paintindex 1119")).toBe(1119);
    expect(parsePaintIndex("paint_index=568")).toBe(568);
    expect(parsePaintIndex("Paint Kit #617")).toBe(617);
  });
  it("rejects anything else", () => {
    for (const s of ["", "abc", "0", "4.18", "pattern 661", "-418"]) expect(parsePaintIndex(s), s).toBeNull();
  });
});

describe("vendored Doppler mapping", () => {
  it("validates", () => {
    expect(() => validateDopplerDataset(data)).not.toThrow();
    expect(data.source.commit).toBe(SHA);
  });

  it("agrees index-for-index with an independent public mapping (kizilovv/cs2-pattern-data)", () => {
    const other = fx("doppler-phases.kizilovv.json").byPaintIndex as Record<string, { phase: string; family: string }>;
    const ours = indexTable(data);
    expect(ours.map((r) => String(r.paintIndex)).sort()).toEqual(Object.keys(other).sort());
    for (const r of ours) {
      const o = other[String(r.paintIndex)];
      expect(r.phase, String(r.paintIndex)).toBe(o.phase);
      expect(r.finish === "Gamma Doppler" ? "gamma-doppler" : "doppler", String(r.paintIndex)).toBe(o.family);
    }
  });

  it("maps the well-known indexes", () => {
    const p = (n: number) => { const h = phaseByIndex(data, n); return h && `${h.finish} ${h.phase}`; };
    expect(p(415)).toBe("Doppler Ruby");
    expect(p(416)).toBe("Doppler Sapphire");
    expect(p(417)).toBe("Doppler Black Pearl");
    expect(p(418)).toBe("Doppler Phase 1");
    expect(p(421)).toBe("Doppler Phase 4");
    expect(p(568)).toBe("Gamma Doppler Emerald");
    expect(p(572)).toBe("Gamma Doppler Phase 4");
    expect(p(618)).toBe("Doppler Phase 2");
    expect(p(855)).toBe("Doppler Phase 4");
    expect(p(1119)).toBe("Gamma Doppler Emerald");
    expect(phaseByIndex(data, 44)).toBeNull();
  });

  it("lists special kits only on their own models", () => {
    expect(phaseByIndex(data, 618)!.entries.map((e) => e.weapon).sort()).toEqual(["Butterfly Knife", "Shadow Daggers"]);
    expect(phaseByIndex(data, 852)!.entries.map((e) => e.weapon)).toEqual(["Talon Knife"]);
    expect(phaseByIndex(data, 1120)!.entries.map((e) => e.weapon)).toEqual(["Glock-18"]);
  });

  it("orders a knife's phases and offers both finishes where they exist", () => {
    expect(phasesFor(data, "Karambit", "Doppler").map((e) => e.phase)).toEqual(["Phase 1", "Phase 2", "Phase 3", "Phase 4", "Ruby", "Sapphire", "Black Pearl"]);
    expect(phasesFor(data, "Karambit", "Gamma Doppler").map((e) => e.paintIndex)).toEqual([569, 570, 571, 572, 568]);
    expect(weaponsWith(data).find((w) => w.weapon === "Talon Knife")?.finishes).toEqual(["Doppler"]);
    expect(weaponsWith(data).find((w) => w.weapon === "Glock-18")?.finishes).toEqual(["Gamma Doppler"]);
  });

  it("only references Steam CDN images", () => {
    for (const e of data.entries) expect(e.image.startsWith("e:") || e.image.startsWith("c:")).toBe(true);
  });
});

describe("building the mapping from the upstream format", () => {
  it("keeps only phased Doppler items and checks the phase against the paint kit name", () => {
    const d = buildDopplerDataset(fx("skins.sample.json"), { commit: SHA, fetchedAt: "2026-12-09" });
    expect(d.entries.map((e) => `${e.weapon}|${e.paintIndex}|${e.phase}|${e.paintKit}`)).toEqual([
      "Bayonet|415|Ruby|am_ruby_marbleized",
      "Butterfly Knife|618|Phase 2|am_doppler_phase2_b",
      "Glock-18|1119|Emerald|am_emerald_marbleized_glock",
      "Karambit|419|Phase 2|am_doppler_phase2",
    ]);
  });
  it("fails when a phase label contradicts the paint kit", () => {
    const bad = fx("skins.sample.json");
    bad[0].phase = "Sapphire"; // kit is am_ruby_marbleized
    expect(() => buildDopplerDataset(bad, { commit: SHA, fetchedAt: "2026-12-09" })).toThrow(/does not match paint kit/);
  });
  it("rejects a mapping where one index means two phases", () => {
    const d: DopplerDataset = { ...data, entries: [...data.entries, { ...data.entries[0], phase: "Phase 4", weapon: "Imaginary" }] };
    expect(() => validateDopplerDataset(d)).toThrow(/two phases/);
  });
});
