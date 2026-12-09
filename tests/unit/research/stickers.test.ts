import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { acceptRefresh, buildStickerDataset, decodeImage, encodeImage, thumb, validateStickerDataset, type StickerDataset } from "@/tools/research/bymykel";
import { DEFAULT_FILTER, PAGE_SIZE, buildHaystacks, expand, filterStickers, paginate } from "@/tools/research/stickers.logic";

const SHA = "2e0a0ccb7f92aeb227d618b6648e983b6defc4cd";
const sample = JSON.parse(readFileSync(path.resolve(__dirname, "../../fixtures/research/stickers.sample.json"), "utf8"));
const full = JSON.parse(gunzipSync(readFileSync(path.resolve(process.cwd(), "src/tools/research/data/stickers.json.gz"))).toString("utf8")) as StickerDataset;

describe("image encoding", () => {
  it("keeps Steam CDN images only and round-trips them", () => {
    const econ = "https://community.akamai.steamstatic.com/economy/image/i0CoZ81Ui0m-9KwlBY1L_18myuGuq1wfhWSa";
    const cdn = "https://cdn.steamstatic.com/apps/730/icons/econ/stickers/dreamhack/dh_gologo1.9cb84d29f38fe347f001e7057a188696bda6f67b.png";
    expect(decodeImage(encodeImage(econ))).toBe(econ);
    expect(decodeImage(encodeImage(cdn))).toBe(cdn);
    expect(encodeImage("https://raw.githubusercontent.com/ByMykel/counter-strike-image-tracker/main/x.png")).toBe("");
    expect(encodeImage("https://evil.example/economy/image/x")).toBe("");
    expect(encodeImage("https://community.akamai.steamstatic.com/economy/image/x?y=<script>")).toBe("");
    expect(decodeImage("")).toBeNull();
    expect(thumb(econ, 128)).toBe(`${econ}/128fx128f`);
    expect(thumb(cdn)).toBe(cdn);
  });
});

describe("building the sticker snapshot", () => {
  const d = buildStickerDataset(sample, { commit: SHA, fetchedAt: "2026-12-09" });
  it("trims records to the catalog fields", () => {
    expect(d.rows.length).toBe(sample.length);
    const shooter = expand(d, d.rows[0]);
    expect(shooter).toMatchObject({ defIndex: 1, name: "Shooter", rarity: "Default", type: "Event", tournament: "2013 DreamHack Winter", effect: "Other" });
    expect(shooter.image).toMatch(/^https:\/\/cdn\.steamstatic\.com\//);
    const gold = d.rows.map((r) => expand(d, r)).find((s) => s.name.includes("pronax"))!;
    expect(gold).toMatchObject({ type: "Autograph", effect: "Gold", tournament: "2015 ESL One Cologne" });
    // the GitHub-hosted image is dropped, not loaded from a third party
    expect(d.rows.map((r) => expand(d, r)).find((s) => s.name.startsWith("Cache"))!.image).toBeNull();
  });
  it("rejects garbage upstream payloads", () => {
    expect(() => buildStickerDataset({ not: "an array" }, { commit: SHA, fetchedAt: "x" })).toThrow();
    expect(() => buildStickerDataset([{ id: 1 }, { id: 2 }], { commit: SHA, fetchedAt: "x" })).toThrow(/invalid/);
  });
  it("refuses to shrink the dataset by more than 10%", () => {
    expect(acceptRefresh(11907, 11907).ok).toBe(true);
    expect(acceptRefresh(11907, 10717).ok).toBe(true); // 90.0%
    expect(acceptRefresh(11907, 10716).ok).toBe(false);
    expect(acceptRefresh(0, 5).ok).toBe(true);
  });
  it("validation catches a short or corrupt snapshot", () => {
    expect(() => validateStickerDataset(d)).toThrow(/expected at least/);
    expect(() => validateStickerDataset({ ...full, source: { ...full.source, commit: "main" } })).toThrow(/SHA/);
    expect(() => validateStickerDataset({ ...full, rows: full.rows.map((r, i) => (i === 3 ? [r[0], r[1], 99, r[3], r[4], r[5], r[6], r[7]] : r)) as StickerDataset["rows"] })).toThrow(/lookup/);
  });
});

describe("vendored snapshot", () => {
  it("validates and records its provenance", () => {
    expect(() => validateStickerDataset(full)).not.toThrow();
    expect(full.source).toMatchObject({ repo: "ByMykel/CSGO-API", commit: SHA, fetchedAt: "2026-12-09" });
    expect(full.rows.length).toBe(11907);
    expect(new Set(full.rows.map((r) => r[0])).size).toBe(full.rows.length);
  });
});

describe("search, filters and pagination", () => {
  const hay = buildHaystacks(full);
  const find = (q: string, extra: Partial<typeof DEFAULT_FILTER> = {}) => filterStickers(full, hay, { ...DEFAULT_FILTER, q, ...extra });

  it("matches every word across name, event and capsule", () => {
    const r = find("s1mple katowice 2019").map((row) => expand(full, row));
    expect(r.length).toBeGreaterThan(0);
    for (const s of r) { expect(s.name.toLowerCase()).toContain("s1mple"); expect(s.tournament).toBe("2019 IEM Katowice"); }
  });
  it("filters by rarity, type, tournament and finish", () => {
    const tour = full.tournaments.indexOf("2014 EMS One Katowice");
    const holo = full.effects.indexOf("Holo");
    const team = full.types.indexOf("Team");
    const r = find("", { tournament: tour, effect: holo, type: team });
    expect(r.length).toBeGreaterThan(5);
    for (const row of r) { expect(row[4]).toBe(tour); expect(row[5]).toBe(holo); expect(row[3]).toBe(team); }
    const contraband = full.rarities.findIndex((x) => x.name === "Contraband");
    expect(find("", { rarity: contraband }).map((row) => row[1])).toEqual(["Howling Dawn"]);
  });
  it("sorts newest, oldest, by name and by rarity", () => {
    expect(find("", { sort: "oldest" })[0][0]).toBe(1);
    const newest = find("", { sort: "newest" });
    expect(newest[0][0]).toBe(Math.max(...full.rows.map((r) => r[0])));
    const byName = find("crown", { sort: "name" }).map((r) => r[1]);
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
    expect(full.rarities[find("", { sort: "rarity" })[0][2]].name).toBe("Contraband");
  });
  it("is accent and punctuation insensitive", () => {
    expect(find("Sticker | Shooter").length).toBe(find("shooter").length);
  });
  it("paginates with clamped page numbers", () => {
    const all = find("");
    const p1 = paginate(all, 1);
    expect(p1.items.length).toBe(PAGE_SIZE);
    expect(p1.pages).toBe(Math.ceil(all.length / PAGE_SIZE));
    expect(paginate(all, 9999).page).toBe(p1.pages);
    expect(paginate(all, -3).page).toBe(1);
    expect(paginate([], 1)).toEqual({ items: [], page: 1, pages: 1 });
  });
});
