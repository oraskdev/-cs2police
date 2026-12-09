/**
 * One or two original sentences per weapon about its role and loadout slot. Prices, damage and other figures are left
 * out on purpose: every number on the weapon pages is rendered from the game-file data, so these notes cannot drift
 * from it. Comparative statements (e.g. "largest magazine") were checked against weapons.json when written and are
 * re-checked by tests/unit/weapons/weapons.test.ts.
 */
export const NOTES: Record<string, string> = {
  weapon_glock: "The Terrorists' default starting pistol. Its secondary fire toggles a three-round burst mode.",
  weapon_hkp2000: "One of the two Counter-Terrorist starting pistols (the other is the USP-S); players choose which one occupies the slot in their loadout.",
  weapon_usp_silencer: "The suppressed Counter-Terrorist starting pistol and the alternative to the P2000 in the same loadout slot. The suppressor can be removed.",
  weapon_elite: "A pair of pistols fired alternately, available to both teams, with the largest magazine of any pistol.",
  weapon_p250: "The cheapest pistol upgrade available to both teams and a common eco-round buy, with more armour penetration than the starting pistols.",
  weapon_tec9: "A Terrorist-only pistol built for close-range aggression on pistol and eco rounds. In the loadout it shares a slot with the CZ75-Auto.",
  weapon_fiveseven: "The Counter-Terrorist counterpart to the Tec-9, with armour penetration close to the Desert Eagle's.",
  weapon_cz75a: "A fully automatic pistol that can replace the Tec-9 or Five-SeveN in a loadout. It has a small magazine and the longest draw time of any pistol.",
  weapon_deagle: "The high-damage pistol available to both teams. A single headshot is lethal through a helmet at close range, which makes it a classic eco-round gamble.",
  weapon_revolver: "The R8 Revolver replaces the Desert Eagle in a loadout. Holding primary fire cocks the hammer before the shot, so it fires later than you click; secondary fire fans the hammer for fast, inaccurate shots.",
  weapon_mac10: "The Terrorists' cheap SMG. Like most SMGs it pays double the rifle kill reward, which makes it a common anti-eco and force-buy choice.",
  weapon_mp9: "The Counter-Terrorist counterpart to the MAC-10, popular on force buys and anti-eco rounds.",
  weapon_mp7: "An all-round SMG available to both teams. It shares a loadout slot with the MP5-SD.",
  weapon_mp5sd: "An SMG with a built-in suppressor that can replace the MP7 in a loadout.",
  weapon_ump45: "An SMG for both teams that hits harder per bullet than the other SMGs but fires more slowly.",
  weapon_p90: "A high-capacity SMG for both teams. It is the most expensive SMG and, unlike the others, pays only the standard kill reward.",
  weapon_bizon: "A cheap SMG for both teams with the largest SMG magazine and low armour penetration, so it is strongest against unarmoured opponents.",
  weapon_galilar: "The Terrorists' cheaper rifle, often bought on half buys or when a full AK-47 buy is not affordable.",
  weapon_famas: "The Counter-Terrorists' cheaper rifle. Its secondary fire toggles a three-round burst mode.",
  weapon_ak47: "The Terrorists' main rifle. Its signature trait is the one-shot headshot through a helmet; the one-tap range below shows how far that holds before damage falloff takes it under 100.",
  weapon_m4a1: "One of the two Counter-Terrorist main rifles. It shares a loadout slot with the M4A1-S and has the larger magazine of the two.",
  weapon_m4a1_silencer: "The suppressed alternative to the M4A4 in the same Counter-Terrorist loadout slot, with a smaller magazine. The suppressor can be removed.",
  weapon_sg556: "The Terrorists' scoped rifle. Zooming in with secondary fire slows your movement.",
  weapon_aug: "The Counter-Terrorists' scoped rifle and the counterpart to the SG 553.",
  weapon_ssg08: "A light bolt-action sniper rifle for both teams. You move faster with it than with any other sniper rifle, which makes it a popular cheaper alternative to the AWP.",
  weapon_awp: "The signature bolt-action sniper rifle, available to both teams. One body shot through Kevlar is lethal, as the kill table shows, and it pays a reduced kill reward.",
  weapon_g3sg1: "The Terrorists' semi-automatic sniper rifle (an 'auto-sniper'), one of the most expensive weapons in the game.",
  weapon_scar20: "The Counter-Terrorists' semi-automatic sniper rifle, the counterpart to the G3SG1.",
  weapon_nova: "The cheapest shotgun, a pump-action available to both teams. Shotgun pellets lose damage quickly with distance.",
  weapon_xm1014: "An automatic shotgun for both teams that reloads shell by shell.",
  weapon_mag7: "The Counter-Terrorists' magazine-fed shotgun, which reloads a whole magazine at once instead of shell by shell.",
  weapon_sawedoff: "The Terrorists' short-range pump-action shotgun, the counterpart to the MAG-7.",
  weapon_m249: "A machine gun for both teams with a 100-round belt. It is the most expensive weapon in the game and you move more slowly with it than with a rifle.",
  weapon_negev: "A machine gun for both teams with the largest magazine in the game. Firing it slows you down considerably.",
  weapon_taser: "The Zeus x27 is a single-shot taser with a very short range that kills in one hit wherever it lands.",
};
