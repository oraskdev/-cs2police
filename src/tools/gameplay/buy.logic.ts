import { ECON } from "./economy.data";
import { lossBonus } from "./economy.logic";
import { GRENADE_LIMIT_FLASH, GRENADE_LIMIT_TOTAL, getItem, priceOf, type BuySide } from "./prices";

export type Loadout = {
  /** Item id of a primary weapon, or "" for none. */
  primary: string;
  /** Item id of a purchased pistol, or "" to keep the free default pistol. */
  pistol: string;
  armor: "" | "item_kevlar" | "item_assaultsuit";
  kit: boolean;
  zeus: boolean;
  smoke: boolean;
  he: boolean;
  /** Molotov for T, Incendiary for CT. */
  fire: boolean;
  decoy: boolean;
  flashes: 0 | 1 | 2;
};

export const EMPTY_LOADOUT: Loadout = { primary: "", pistol: "", armor: "", kit: false, zeus: false, smoke: false, he: false, fire: false, decoy: false, flashes: 0 };

export function fireGrenadeId(side: BuySide): string {
  return side === "T" ? "weapon_molotov" : "weapon_incgrenade";
}

export function grenadeCount(l: Loadout): number {
  return (l.smoke ? 1 : 0) + (l.he ? 1 : 0) + (l.fire ? 1 : 0) + (l.decoy ? 1 : 0) + l.flashes;
}

export type LoadoutCheck = { cost: number; lines: { name: string; price: number }[]; errors: string[] };

/** Prices a loadout for one side and reports rule violations (wrong side, grenade limits). */
export function priceLoadout(side: BuySide, l: Loadout): LoadoutCheck {
  const lines: { name: string; price: number }[] = [];
  const errors: string[] = [];
  const add = (id: string, times = 1) => {
    const it = getItem(id);
    if (!it) { errors.push(`Unknown item ${id}.`); return; }
    if (!it.sides.includes(side)) { errors.push(`${it.name} cannot be bought on the ${side} side.`); return; }
    for (let i = 0; i < times; i++) lines.push({ name: it.name, price: it.price });
  };
  if (l.primary) add(l.primary);
  if (l.pistol) add(l.pistol);
  if (l.armor) add(l.armor);
  if (l.kit) {
    if (side === "CT") add("item_defuser");
    else errors.push("Only Counter-Terrorists can buy a defuse kit.");
  }
  if (l.zeus) add("weapon_taser");
  if (l.smoke) add("weapon_smokegrenade");
  if (l.flashes) add("weapon_flashbang", Math.min(l.flashes, GRENADE_LIMIT_FLASH));
  if (l.he) add("weapon_hegrenade");
  if (l.fire) add(fireGrenadeId(side));
  if (l.decoy) add("weapon_decoy");
  if (l.flashes > GRENADE_LIMIT_FLASH) errors.push(`A player can carry at most ${GRENADE_LIMIT_FLASH} flashbangs.`);
  if (grenadeCount(l) > GRENADE_LIMIT_TOTAL) errors.push(`A player can carry at most ${GRENADE_LIMIT_TOTAL} grenades in total.`);
  return { cost: lines.reduce((s, x) => s + x.price, 0), lines, errors };
}

/**
 * Reference loadouts used to label what a bankroll can afford. These are planning conventions
 * chosen by this tool (they are not game rules) and are shown to the user next to the result.
 */
export function referenceLoadouts(side: BuySide): { full: Loadout; force: Loadout } {
  if (side === "T") return {
    full: { ...EMPTY_LOADOUT, primary: "weapon_ak47", armor: "item_assaultsuit", smoke: true, flashes: 1, fire: true },
    force: { ...EMPTY_LOADOUT, primary: "weapon_mac10", armor: "item_kevlar" },
  };
  return {
    full: { ...EMPTY_LOADOUT, primary: "weapon_m4a1_silencer", armor: "item_assaultsuit", kit: true, smoke: true, flashes: 1, fire: true },
    force: { ...EMPTY_LOADOUT, primary: "weapon_mp9", armor: "item_kevlar" },
  };
}

export function fullBuyCost(side: BuySide): number {
  return priceLoadout(side, referenceLoadouts(side).full).cost;
}
export function forceBuyCost(side: BuySide): number {
  return priceLoadout(side, referenceLoadouts(side).force).cost;
}

export type Tier = "full" | "force" | "eco";

/** What a bankroll can afford, using the reference loadouts above. */
export function affordTier(side: BuySide, money: number): Tier {
  if (money >= fullBuyCost(side)) return "full";
  if (money >= forceBuyCost(side)) return "force";
  return "eco";
}

export function clampMoney(n: number | ""): number {
  if (n === "" || !Number.isFinite(n)) return 0;
  return Math.min(ECON.maxMoney, Math.max(0, Math.trunc(n)));
}

export type PlayerPlan = {
  money: number;
  cost: number;
  remaining: number;
  affordable: boolean;
  shortBy: number;
  canAfford: Tier;
  errors: string[];
  /** Guaranteed money next round if this round is lost (before kill rewards), capped at $16,000. */
  nextIfLoss: number;
  nextTierIfLoss: Tier;
};

export type TeamPlan = {
  players: PlayerPlan[];
  totalMoney: number;
  totalCost: number;
  allAffordable: boolean;
  fullBuyCost: number;
  forceBuyCost: number;
  /** How many players could afford the reference full buy right now. */
  canFullBuyNow: number;
  /** How many could afford it next round after buying this plan and losing. */
  canFullBuyAfterLoss: number;
  lossAward: number;
  verdict: Tier;
};

export type PlanOptions = {
  /** Your team's current loss-bonus level (0-4), i.e. what a loss this round would pay. */
  lossLevel: number;
  /** T side only: the bomb gets planted before the round is lost (+$600 each). */
  plantBonus?: boolean;
};

export function planTeam(side: BuySide, players: { money: number | ""; loadout: Loadout }[], opts: PlanOptions): TeamPlan {
  const lossAward = lossBonus(opts.lossLevel) + (side === "T" && opts.plantBonus ? ECON.plantedButDefused : 0);
  const out = players.map((p): PlayerPlan => {
    const money = clampMoney(p.money);
    const check = priceLoadout(side, p.loadout);
    const affordable = check.cost <= money;
    const remaining = affordable ? money - check.cost : money;
    const nextIfLoss = Math.min(ECON.maxMoney, remaining + lossAward);
    return {
      money, cost: check.cost, remaining, affordable, shortBy: affordable ? 0 : check.cost - money,
      canAfford: affordTier(side, money), errors: check.errors, nextIfLoss, nextTierIfLoss: affordTier(side, nextIfLoss),
    };
  });
  const full = out.filter((p) => p.canAfford === "full").length;
  const force = out.filter((p) => p.canAfford !== "eco").length;
  const n = out.length;
  return {
    players: out,
    totalMoney: out.reduce((s, p) => s + p.money, 0),
    totalCost: out.reduce((s, p) => s + p.cost, 0),
    allAffordable: out.every((p) => p.affordable && p.errors.length === 0),
    fullBuyCost: fullBuyCost(side),
    forceBuyCost: forceBuyCost(side),
    canFullBuyNow: full,
    canFullBuyAfterLoss: out.filter((p) => p.nextTierIfLoss === "full").length,
    lossAward,
    verdict: n > 0 && full === n ? "full" : n > 0 && force === n ? "force" : "eco",
  };
}

/** Convenience for tests and examples. */
export function costOf(ids: string[]): number {
  return ids.reduce((s, id) => s + priceOf(id), 0);
}
