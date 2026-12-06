import { describe, expect, it } from "vitest";
import { EMPTY_LOADOUT, affordTier, costOf, forceBuyCost, fullBuyCost, grenadeCount, planTeam, priceLoadout, type Loadout } from "@/tools/gameplay/buy.logic";
import { ITEMS, getItem, itemsFor, priceOf } from "@/tools/gameplay/prices";

describe("price list", () => {
  it("matches the values read from weapons.vdata", () => {
    const p = Object.fromEntries(ITEMS.map((i) => [i.id, i.price]));
    expect(p).toMatchObject({
      weapon_ak47: 2700, weapon_m4a1: 2900, weapon_m4a1_silencer: 2900, weapon_awp: 4750, weapon_famas: 1950, weapon_galilar: 1800,
      weapon_aug: 3300, weapon_sg556: 3000, weapon_ssg08: 1700, weapon_mac10: 1050, weapon_mp9: 1250, weapon_mp7: 1400, weapon_mp5sd: 1400,
      weapon_ump45: 1200, weapon_bizon: 1300, weapon_p90: 2350, weapon_deagle: 700, weapon_p250: 300, weapon_tec9: 500, weapon_fiveseven: 500,
      weapon_cz75a: 500, weapon_revolver: 600, weapon_elite: 300, weapon_nova: 1050, weapon_xm1014: 2000, weapon_mag7: 1300, weapon_sawedoff: 1100,
      weapon_negev: 1700, weapon_m249: 5200, weapon_g3sg1: 5000, weapon_scar20: 5000, item_kevlar: 650, item_assaultsuit: 1000, item_defuser: 400,
      weapon_taser: 200, weapon_flashbang: 200, weapon_smokegrenade: 300, weapon_hegrenade: 300, weapon_molotov: 400, weapon_incgrenade: 500, weapon_decoy: 50,
    });
  });
  it("has unique ids and side restrictions", () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    expect(itemsFor("T").some((i) => i.id === "weapon_m4a1")).toBe(false);
    expect(itemsFor("CT").some((i) => i.id === "weapon_ak47")).toBe(false);
    expect(itemsFor("CT", ["kit"]).map((i) => i.id)).toEqual(["item_defuser"]);
    expect(getItem("nope")).toBeUndefined();
    expect(() => priceOf("nope")).toThrow();
  });
});

describe("loadouts", () => {
  const tFull: Loadout = { ...EMPTY_LOADOUT, primary: "weapon_ak47", armor: "item_assaultsuit", smoke: true, flashes: 2, fire: true };
  it("prices a T rifle buy", () => {
    const c = priceLoadout("T", tFull);
    expect(c.cost).toBe(2700 + 1000 + 300 + 400 + 400);
    expect(c.errors).toEqual([]);
    expect(grenadeCount(tFull)).toBe(4);
  });
  it("uses the incendiary price on CT and adds the kit", () => {
    expect(priceLoadout("CT", { ...EMPTY_LOADOUT, primary: "weapon_m4a1", fire: true, kit: true }).cost).toBe(2900 + 500 + 400);
  });
  it("rejects wrong-side items, kits on T and more than four grenades", () => {
    expect(priceLoadout("CT", { ...EMPTY_LOADOUT, primary: "weapon_ak47" }).errors[0]).toMatch(/AK-47 cannot be bought on the CT side/);
    expect(priceLoadout("T", { ...EMPTY_LOADOUT, kit: true }).errors[0]).toMatch(/defuse kit/);
    expect(priceLoadout("T", { ...tFull, he: true }).errors[0]).toMatch(/at most 4 grenades/);
  });
  it("reference buys", () => {
    expect(fullBuyCost("T")).toBe(4600); // AK 2700 + armour 1000 + smoke 300 + flash 200 + molotov 400
    expect(fullBuyCost("CT")).toBe(5300); // M4A1-S 2900 + 1000 + kit 400 + 300 + 200 + incendiary 500
    expect(forceBuyCost("T")).toBe(1700); // MAC-10 1050 + kevlar 650
    expect(forceBuyCost("CT")).toBe(1900); // MP9 1250 + kevlar 650
    expect(affordTier("T", 4600)).toBe("full");
    expect(affordTier("T", 4599)).toBe("force");
    expect(affordTier("CT", 1899)).toBe("eco");
    expect(costOf(["weapon_awp", "item_assaultsuit"])).toBe(5750);
  });
});

describe("planTeam", () => {
  it("computes remaining money and next-round money after a loss", () => {
    const players = [
      { money: 4750, loadout: { ...EMPTY_LOADOUT, primary: "weapon_ak47", armor: "item_assaultsuit" as const, smoke: true } },
      { money: 2000, loadout: { ...EMPTY_LOADOUT, primary: "weapon_ak47" } },
      { money: "" as const, loadout: EMPTY_LOADOUT },
    ];
    const plan = planTeam("T", players, { lossLevel: 2 });
    expect(plan.lossAward).toBe(2400);
    expect(plan.players[0]).toMatchObject({ cost: 4000, remaining: 750, affordable: true, nextIfLoss: 3150, nextTierIfLoss: "force", canAfford: "full" });
    expect(plan.players[1]).toMatchObject({ cost: 2700, affordable: false, shortBy: 700, remaining: 2000, nextIfLoss: 4400 });
    expect(plan.players[2]).toMatchObject({ money: 0, cost: 0, nextIfLoss: 2400, canAfford: "eco" });
    expect(plan.allAffordable).toBe(false);
    expect(plan.totalCost).toBe(6700);
    expect(plan.verdict).toBe("eco");
    expect(plan.canFullBuyNow).toBe(1);
  });
  it("adds the $600 plant award for T only and caps at $16,000", () => {
    const p = [{ money: 15000, loadout: EMPTY_LOADOUT }];
    expect(planTeam("T", p, { lossLevel: 4, plantBonus: true }).lossAward).toBe(4000);
    expect(planTeam("CT", p, { lossLevel: 4, plantBonus: true }).lossAward).toBe(3400);
    expect(planTeam("T", p, { lossLevel: 4, plantBonus: true }).players[0].nextIfLoss).toBe(16000);
  });
  it("labels a team full buy and force buy", () => {
    const five = (money: number) => Array.from({ length: 5 }, () => ({ money, loadout: EMPTY_LOADOUT }));
    expect(planTeam("CT", five(5300), { lossLevel: 0 }).verdict).toBe("full");
    expect(planTeam("CT", five(2000), { lossLevel: 0 }).verdict).toBe("force");
    expect(planTeam("CT", five(2000), { lossLevel: 4 }).canFullBuyAfterLoss).toBe(5); // 2000 + 3400 = 5400
  });
});
