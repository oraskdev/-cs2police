import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-utility-basics",
  title: "CS2 Utility Basics: Smokes, Flashes, Molotovs and HE Grenades",
  description: "CS2 utility basics for newer players: what smokes, flashbangs, Molotovs, HE grenades and decoys do, what they cost, how to throw them and when to use each.",
  category: "gameplay",
  summary: "Utility wins rounds by taking away what the other team can see or where they can stand. Smokes block a line of sight, flashbangs make a peek safe, Molotovs and incendiaries deny a position, and HE grenades finish damaged opponents or open a smoke. You can carry four grenades, at most two of them flashbangs, and a full set costs $1,100 to $1,200.",
  body: `## The grenades at a glance

Prices are from the weapon data of the live build dated 30 November 2026.

| Grenade | Price | Main job |
|---|---|---|
| Smoke grenade | $300 | Block a line of sight |
| Flashbang | $200 | Blind opponents so a teammate can peek |
| Molotov (T) | $400 | Deny an area with fire |
| Incendiary grenade (CT) | $500 | The same, for Counter-Terrorists |
| HE grenade | $300 | Damage, and clearing smoke briefly |
| Decoy | $50 | Fake gunfire sounds |

In competitive modes you can carry four grenades, with a maximum of two flashbangs. Since the 22 September 2026 update the limit also restricts how many grenades you can purchase in a round.

A typical full set is a smoke, two flashbangs and a fire grenade: $1,100 for a Terrorist and $1,200 for a Counter-Terrorist. The [economy guide](/guides/cs2-economy-guide) shows how that fits into a full buy.

## Smoke grenades

A smoke is the most important grenade in the game because it changes what is possible for both teams. Attackers smoke the positions defenders watch from, so they can cross open ground. Defenders smoke a choke point to delay a push, or the bomb to cover a defuse.

CS2's smokes behave differently from older versions. Valve describes them as dynamic volumetric objects that interact with the environment and react to lighting, gunfire and explosions. Three consequences:

- **Smoke fills the space it lands in.** According to Valve it seeps through open doorways and broken windows, travels up and down stairs, expands along corridors and merges with other smokes. Where a smoke lands matters more than the exact pixel you aimed at.
- **Bullets and HE grenades move it.** In Valve's words, they can push smoke to briefly clear sightlines or expand occlusion. An HE grenade thrown into a smoke opens a hole for a moment, which can be enough to spot or shoot a player behind it.
- **Smoke puts out fire.** A smoke landing on a Molotov or incendiary extinguishes the flames. This is the standard answer to being burned out of a position.

Since July 2026 the bomb explosion also interacts with smoke clouds and fire.

We could not find the smoke duration in a primary source. Community guides give roughly 20 seconds. If a strategy depends on the exact time, measure it in a practice match.

## Flashbangs

A flashbang blinds and deafens players who are looking towards it when it detonates. How long depends on distance and on how directly the player was facing it; turning away reduces the effect a great deal.

Good flash habits:

1. **Flash for a teammate, not for yourself.** The strongest flash is thrown by a player who is not peeking, so that the peeker is already moving when it pops.
2. **Make it pop out of sight.** A flash that bounces round a corner or drops from above gives the opponent no time to turn away. One that flies straight at them is easy to dodge.
3. **Call it.** Say "flashing" before you throw, so your team does not look at it. Blinding your own entry player is the classic mistake.
4. **Turn away from enemy flashes.** When you hear or see one coming, look at a wall or the floor, then turn back.

## Molotovs and incendiary grenades

Fire grenades deny space. Nobody can stand in the flames for long, so a Molotov on a common hiding spot either forces the player out or proves that it is empty. Defenders use incendiaries to stop a rush through a narrow entrance.

The variables in the current build set an average flame lifetime of 7 seconds for the Molotov and 5.5 seconds for the incendiary. In July 2025 Valve made incendiary fire spread more rapidly, with the stated aim of countering rushing Terrorists. A fire grenade that does not touch the ground for about two seconds bursts in the air and has no effect, so very long throws need a surface to land on.

Uses worth learning first:

- Burn the default plant spot or a close corner before entering a bomb site.
- As a defender, burn the entrance when you hear a rush, then fall back.
- After the bomb is planted, burn the bomb to stop a defuse. Listen for a smoke, since it will put the fire out.

## HE grenades

The HE grenade deals damage in a radius, reduced by distance and by armour. It rarely kills a full-health player by itself. Its real uses are:

- Finishing opponents who were already damaged.
- Damaging a group in a known position, such as players stacked behind a door.
- Punishing an eco round, when opponents have no armour.
- Opening a hole in a smoke.

Exact damage figures are not in the files we checked, so we do not quote them.

## How to throw

Each grenade can be thrown three ways. These are long-standing controls described the same way by every community guide:

| Input | Throw |
|---|---|
| Primary attack (left mouse button) | Full-strength throw |
| Secondary attack (right mouse button) | Short underhand lob |
| Both buttons together | Medium throw |

Movement adds to the throw: running forward lengthens it, and jumping adds height.

**Jump throws.** Many line-ups need a jump throw. Hold the attack button, jump, and release at once. Valve made this consistent without a bind in August 2024, improved it again in May 2026, and a short sound confirms a correct jump throw. Binds that combine jump and attack are ignored by default.

**The grenade crosshair.** The Crosshair/Scopes settings have a Grenade Line-up group for showing an extra reticle while holding each grenade type, which helps with repeatable line-ups.

## Using utility as a team

- **Trade grenades for information.** If a Molotov shows that a corner is empty, it has done its job.
- **Do not throw everything at once.** Keep at least one grenade for after the plant or for a retake.
- **Combine.** Smoke to cross, flash to enter, fire to clear a corner: three players each throwing one grenade is far stronger than one player throwing three.
- **Drop grenades.** A teammate with a better position for a smoke should be the one throwing it.
- **Watch what the other team throws.** If they smoke the same spot every round, you know where they are going.
`,
  faq: [
    { q: "How many grenades can you carry in CS2?", a: "Four in total in competitive modes, of which at most two can be flashbangs. Since September 2026 the same limit also applies to how many you can buy in a round, so you cannot buy extra to hand out beyond it." },
    { q: "How long does a smoke last in CS2?", a: "Valve does not publish the duration in the files we checked. Community guides put it at around 20 seconds. Time it yourself in a practice match if a line-up depends on it." },
    { q: "Do I need a jump-throw bind in CS2?", a: "No. Valve made jump throws reliable without a bind in August 2024, and binds that combine jump and attack are ignored by default on official servers. Jump and release the grenade at the top of the motion; a sound confirms a correct jump throw." },
    { q: "What is the difference between a Molotov and an incendiary grenade?", a: "The Molotov is the Terrorist version and costs $400; the incendiary is the Counter-Terrorist version and costs $500. The incendiary's flames last a shorter time by default, and since July 2025 its fire spreads more rapidly." },
  ],
  sources: [
    { label: "CS2 weapon data, live build: grenade prices (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata" },
    { label: "CS2 competitive game mode config, live build: grenade limits (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/cfg/gamemode_competitive.cfg" },
    { label: "Valve: Counter-Strike 2 overview page, responsive smokes", url: "https://www.counter-strike.net/cs2" },
    { label: "Valve: Side-stepping Skill, 19 August 2024 (jump throws without binds)", url: "https://store.steampowered.com/news/app/730/view/6500469346429600836" },
    { label: "CS2 release notes, 16 July 2025: incendiary fire spreads more rapidly", url: "https://store.steampowered.com/news/app/730/view/529852487375519749" },
    { label: "CS2 release notes, 22 September 2026: grenade limit applies to purchases", url: "https://store.steampowered.com/news/app/730/view/674006995886407685" },
    { label: "CS2 release notes, 20 July 2026: bomb explosion interacts with smoke and fire", url: "https://store.steampowered.com/news/app/730/view/698770449667982800" },
    { label: "CSDB: CS2 grenade guide (secondary source for durations and throw types)", url: "https://csdb.gg/guides/grenade-guide/" },
  ],
  relatedTools: ["cs2-practice-config-generator", "cs2-buy-binds-generator", "cs2-map-callouts", "cs2-round-timers"],
  relatedGuides: ["how-to-practice-in-cs2", "cs2-economy-guide", "cs2-map-callouts-how-to-learn-them"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
