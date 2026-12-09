import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-damage-works-in-cs2",
  title: "How Damage Works in CS2: Armour, Hitboxes and Range",
  description: "How CS2 calculates damage: base damage, range falloff, head, stomach and leg multipliers, armour penetration and walls, with worked AK-47, M4 and AWP examples.",
  category: "gameplay",
  summary: "Every bullet starts with the weapon's base damage, loses a little per 500 units of distance, is multiplied by the hitbox (head ×4 for most guns, stomach ×1.25, legs ×0.75), and, if armour covers that hitbox, only the weapon's armour penetration share reaches your health. That is why an AK-47 headshot kills through a helmet at close range and an M4A4 headshot does not.",
  body: `## The four steps

For one bullet, the health damage is:

1. **Base damage** from the weapon's game data. The AK-47 has 36, the M4A4 33, the AWP 115.
2. **Range falloff:** base × range modifier ^ (distance ÷ 500). Each weapon has its own range modifier; the AK-47's is 0.98, so it keeps 98% of its damage every 500 units.
3. **Hitbox multiplier:** head × the weapon's headshot multiplier (4 for most guns), stomach × 1.25, chest and arms × 1, legs × 0.75.
4. **Armour:** if armour covers the hitbox, multiply by the weapon's **armour penetration**, which is half its armour ratio. Kevlar covers the chest, stomach and arms; the helmet covers the head; nothing covers the legs.

The result is rounded down. Steps 1, 2 and 4 use numbers stored per weapon in the game's \`weapons.vdata\` file. The hitbox multipliers are engine values that are not stored per weapon; the stomach and leg values come from the community's documentation of the damage system.

## Worked examples at close range

| Weapon | Head, helmet | Head, no helmet | Chest, Kevlar | Chest, no armour | Legs |
|---|---|---|---|---|---|
| AK-47 | 111 | 144 | 27 | 36 | 27 |
| M4A4 | 92 | 132 | 23 | 33 | 24 |
| M4A1-S | 92 | 132 | 26 | 38 | 28 |
| AWP | 448 | 460 | 112 | 115 | 86 |
| Desert Eagle | 192 | 206 | 49 | 53 | 39 |
| USP-S | 70 | 140 | 17 | 35 | 26 |

These are calculated from the current game data with the steps above, at point-blank range against a full-health player. Every weapon has its own page with the full table, kill counts at different distances and a calculator: start at [CS2 weapon stats](/weapons).

## What the numbers explain

- **The AK-47 one-tap.** 36 × 4 × 0.775 = 111.6, rounded down to 111, which is more than 100. Range falloff takes it under 100 at roughly 2,700 units, so beyond that a helmeted headshot no longer kills.
- **Why M4 headshots need a second bullet against a helmet.** Both M4s end at 92 against a helmet, so a single headshot leaves the target alive. Without a helmet they do 132 and kill.
- **Why helmets matter on eco rounds.** The USP-S does 140 to a bare head but only 70 to a helmet. Buying a helmet against pistols halves headshot damage.
- **Why the AWP kills with a body shot.** 115 × 0.975 = 112 through Kevlar on the chest, stomach or arms. Only the legs (86) let a full-health target survive.
- **Why leg shots are not as bad as they look against armour.** Legs ignore armour. A USP-S does 26 to the legs but only 17 to an armoured chest.

## Range falloff in practice

Falloff matters most for SMGs, pistols and shotguns, whose range modifiers are lower. An AK-47 chest shot through Kevlar drops from 27 at close range to 26 at 1,000 units, a small change. The Glock-18, with a range modifier of 0.85, loses more than a quarter of its damage over the same distance: an armoured chest shot drops from 14 to 10. For scale, a standing player is 72 units tall.

## Walls

Shooting through a wall or object reduces damage further, depending on the weapon's **penetration power** and the material and thickness. The per-material values are not published per weapon in the game data, so no calculator can give exact wallbang numbers. What you can compare is penetration power: rifles and snipers have 2 or more, most SMGs and pistols 1. The [wall penetration reference](/cs2-wall-penetration-reference) lists it for every weapon.

## Armour and money

Kevlar costs \$650 and Kevlar plus helmet \$1,000. Whether the helmet is worth it depends on what the other team is likely to buy: against AK-47s it does not stop the one-tap at normal ranges, but it does against M4s, Famas and most pistols. See the [economy guide](/guides/cs2-economy-guide) for when to buy what.

## Practise the part that matters

Knowing the numbers tells you where to aim, not how to hit it. Keep your crosshair at head height with the [aim trainer](/cs2-aim-trainer), and learn spray control with the [spray pattern trainer](/cs2-spray-pattern-trainer), which uses illustrative patterns rather than the exact in-game sprays.
`,
  faq: [
    { q: "How much damage does an AK-47 headshot do in CS2?", a: "111 against a helmet and 144 without one at close range, so it kills a full-health player either way. Through a helmet that holds up to roughly 2,700 units." },
    { q: "Does armour protect the legs in CS2?", a: "No. Kevlar covers the chest, stomach and arms and the helmet covers the head. Leg shots always do full leg damage." },
    { q: "Why does the M4 not one-tap with a helmet?", a: "Both M4s have 70% armour penetration, so a headshot does 92 to a helmeted player, eight short of a kill." },
    { q: "Are these numbers measured in game?", a: "They are calculated from the weapon values in the game files using the formula above. Walls, armour running out and lower health change the result." },
  ],
  sources: [S.weaponsVdata, S.hitgroups, S.convars],
  relatedTools: ["cs2-wall-penetration-reference", "cs2-buy-round-planner", "cs2-spray-pattern-trainer", "cs2-aim-trainer"],
  relatedGuides: ["cs2-economy-guide", "cs2-damage-prediction-settings-explained", "cs2-utility-basics"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
