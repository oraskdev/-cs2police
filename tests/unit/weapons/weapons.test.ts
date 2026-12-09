import { describe, expect, it } from "vitest";
import {
  WEAPONS, WEAPON_SOURCE, getWeapon, hitDamage, hitsToKill, oneShotRange, rpm, weaponNote, weaponSeo, minTimeToKillMs, CATEGORY_ORDER,
} from "@/content/weapons";
import { NOTES } from "@/content/weapons/notes";

const by = (id: string) => {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) throw new Error(id);
  return w;
};
const of = (type: string) => WEAPONS.filter((w) => w.type === type);
const max = <T,>(xs: T[], f: (x: T) => number | null) => Math.max(...xs.map((x) => f(x) ?? -Infinity));

describe("weapon dataset integrity", () => {
  it("has 35 weapons with unique ids, slugs and item definition indexes", () => {
    expect(WEAPONS.length).toBe(35);
    for (const key of ["id", "slug", "defIndex", "name"] as const) expect(new Set(WEAPONS.map((w) => w[key])).size).toBe(35);
  });

  it("has complete, plausible values for every weapon", () => {
    for (const w of WEAPONS) {
      expect(w.slug, w.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(CATEGORY_ORDER).toContain(w.type);
      expect(w.damage).toBeGreaterThan(0);
      expect(w.price).toBeGreaterThanOrEqual(0);
      expect(w.clipSize).toBeGreaterThan(0);
      expect(w.cycleTime).toBeGreaterThan(0);
      expect(w.rangeModifier).toBeGreaterThan(0);
      expect(w.rangeModifier).toBeLessThanOrEqual(1);
      expect(w.sides.length).toBeGreaterThan(0);
      expect(getWeapon(w.slug)).toBe(w);
    }
  });

  it("cites the pinned game files", () => {
    expect(WEAPON_SOURCE.vdataUrl).toMatch(/^https:\/\/github\.com\/SteamDatabase\/GameTracking-CS2\/blob\/[0-9a-f]{40}\//);
    expect(WEAPON_SOURCE.itemsUrl).toMatch(/^https:\/\/github\.com\/SteamDatabase\/GameTracking-CS2\/blob\/[0-9a-f]{40}\//);
    expect(WEAPON_SOURCE.hitgroupUrl).toMatch(/^https:\/\//);
  });

  it("has a role note for every weapon and no note for unknown ids", () => {
    for (const w of WEAPONS) expect(weaponNote(w), w.id).toBeTruthy();
    for (const id of Object.keys(NOTES)) expect(WEAPONS.some((w) => w.id === id), id).toBe(true);
  });

  it("builds unique SEO titles and descriptions within crawl limits", () => {
    const seo = WEAPONS.map(weaponSeo);
    expect(new Set(seo.map((s) => s.title)).size).toBe(35);
    expect(new Set(seo.map((s) => s.description)).size).toBe(35);
    for (const s of seo) {
      expect(s.title.length + " | CS2Police".length, s.title).toBeLessThanOrEqual(70);
      expect(s.description.length, s.path).toBeGreaterThanOrEqual(70);
      expect(s.description.length, s.path).toBeLessThanOrEqual(170);
    }
  });
});

describe("damage maths", () => {
  const ak = by("weapon_ak47"), m4 = by("weapon_m4a1"), awp = by("weapon_awp"), usp = by("weapon_usp_silencer");

  it("reproduces the well-known close-range numbers", () => {
    expect(hitDamage(ak, "head", "helmet")).toBe(111);
    expect(hitDamage(ak, "head", "none")).toBe(144);
    expect(hitDamage(ak, "chest", "kevlar")).toBe(27);
    expect(hitDamage(m4, "head", "helmet")).toBe(92);
    expect(hitDamage(awp, "chest", "kevlar")).toBe(112);
    expect(hitDamage(awp, "legs", "helmet")).toBe(86);
    expect(hitDamage(usp, "head", "helmet")).toBe(70);
  });

  it("applies armour only to covered hitboxes", () => {
    expect(hitDamage(ak, "legs", "helmet")).toBe(hitDamage(ak, "legs", "none"));
    expect(hitDamage(ak, "head", "kevlar")).toBe(hitDamage(ak, "head", "none"));
    expect(hitDamage(ak, "chest", "kevlar")).toBeLessThan(hitDamage(ak, "chest", "none"));
  });

  it("loses damage with distance and finds the AK one-tap limit", () => {
    expect(hitDamage(ak, "chest", "kevlar", 1000)).toBeLessThan(hitDamage(ak, "chest", "kevlar", 0));
    const r = oneShotRange(ak, "head", "helmet")!;
    expect(r).toBeGreaterThan(2500);
    expect(r).toBeLessThan(3000);
    expect(hitDamage(ak, "head", "helmet", r)).toBeGreaterThanOrEqual(100);
    expect(hitDamage(ak, "head", "helmet", r + 50)).toBeLessThan(100);
    expect(oneShotRange(m4, "head", "helmet")).toBeNull();
  });

  it("counts hits and time to kill", () => {
    expect(hitsToKill(ak, "chest", "kevlar")).toBe(4);
    expect(hitsToKill(awp, "chest", "kevlar")).toBe(1);
    expect(rpm(ak)).toBe(600);
    expect(minTimeToKillMs(ak, 4)).toBe(300);
  });
});

// Re-checks every comparative claim in src/content/weapons/notes.ts against the data, so a game update that breaks one fails here.
describe("role notes match the data", () => {
  it("pistols", () => {
    expect(by("weapon_elite").clipSize).toBe(max(of("pistol"), (w) => w.clipSize));
    expect(by("weapon_cz75a").deployTime).toBe(max(of("pistol"), (w) => w.deployTime));
    expect(by("weapon_cz75a").fullAuto).toBe(true);
    const p250 = by("weapon_p250");
    for (const id of ["weapon_glock", "weapon_hkp2000", "weapon_usp_silencer"]) expect(p250.armorPenetration).toBeGreaterThan(by(id).armorPenetration);
    expect(Math.abs(by("weapon_fiveseven").armorPenetration - by("weapon_deagle").armorPenetration)).toBeLessThan(0.05);
    expect(by("weapon_glock").burstMode).toBe(true);
    expect(by("weapon_glock").sides).toEqual(["t"]);
    expect(by("weapon_tec9").sides).toEqual(["t"]);
    expect(hitDamage(by("weapon_deagle"), "head", "helmet")).toBeGreaterThanOrEqual(100);
  });

  it("SMGs", () => {
    const smgs = of("submachinegun");
    const p90 = by("weapon_p90");
    expect(p90.price).toBe(max(smgs, (w) => w.price));
    expect(p90.killAward).toBe(by("weapon_ak47").killAward);
    expect(smgs.filter((w) => w.killAward === 2 * by("weapon_ak47").killAward).length).toBeGreaterThan(smgs.length / 2);
    expect(by("weapon_bizon").clipSize).toBe(max(smgs, (w) => w.clipSize));
    const ump = by("weapon_ump45");
    expect(ump.damage).toBe(max(smgs, (w) => w.damage));
    expect(ump.cycleTime).toBe(max(smgs, (w) => w.cycleTime));
    expect(by("weapon_mp5sd").silencer).toBe("integrated");
  });

  it("rifles, snipers, shotguns and machine guns", () => {
    expect(by("weapon_galilar").price).toBeLessThan(by("weapon_ak47").price!);
    expect(by("weapon_famas").price).toBeLessThan(by("weapon_m4a1").price!);
    expect(by("weapon_famas").burstMode).toBe(true);
    expect(by("weapon_m4a1").clipSize).toBeGreaterThan(by("weapon_m4a1_silencer").clipSize);
    expect(by("weapon_m4a1_silencer").silencer).toBe("detachable");
    expect(by("weapon_ssg08").maxSpeed).toBe(max(of("sniper_rifle"), (w) => w.maxSpeed));
    expect(by("weapon_awp").killAward).toBeLessThan(by("weapon_ak47").killAward);
    const top = [...WEAPONS].sort((a, b) => (b.price ?? 0) - (a.price ?? 0)).slice(0, 4).map((w) => w.id);
    expect(top).toContain("weapon_g3sg1");
    expect(by("weapon_m249").price).toBe(max(WEAPONS, (w) => w.price));
    expect(by("weapon_m249").clipSize).toBe(100);
    expect(by("weapon_m249").maxSpeed).toBeLessThan(by("weapon_ak47").maxSpeed);
    expect(by("weapon_negev").clipSize).toBe(max(WEAPONS, (w) => w.clipSize));
    const shotguns = of("shotgun");
    expect(by("weapon_nova").price).toBe(Math.min(...shotguns.map((w) => w.price ?? Infinity)));
    expect(by("weapon_xm1014").fullAuto).toBe(true);
    expect(by("weapon_xm1014").reloadTime).toBeNull();
    expect(by("weapon_mag7").reloadTime).not.toBeNull();
    expect(by("weapon_mag7").sides).toEqual(["ct"]);
    expect(by("weapon_sawedoff").sides).toEqual(["t"]);
  });
});
