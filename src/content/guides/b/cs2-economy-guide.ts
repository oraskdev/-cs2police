import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-economy-guide",
  title: "CS2 Economy Guide: Loss Bonus, Kill Rewards and Buy Rounds",
  description: "A CS2 economy guide built from the live game files: round win money, the loss bonus ladder, kill rewards by weapon, and how to decide when to buy or save.",
  category: "gameplay",
  summary: "In competitive CS2 you start each half with $800 and can hold at most $16,000. A round win pays every player $3,250 or $3,500, a loss pays between $1,400 and $3,400 depending on how many rounds your team has lost recently, and gun kills pay $100 to $900 depending on the weapon. Good economy play means the whole team buying or saving together, so you fight with full equipment as often as possible.",
  body: `## Where these numbers come from

Economy values change with patches, and many tables online are out of date. Every figure below was read from the competitive game mode configuration and the weapon data of the live build dated 30 November 2026. They apply to Competitive and Premier. Casual and other modes use different values.

## The basics

| Rule | Value |
|---|---|
| Start money each half | $800 |
| Maximum money | $16,000 |
| Rounds in regulation | 24 (first to 13), sides swap after 12 |
| Buy time | 20 seconds after the freeze time ends |
| Overtime start money | $10,000 |
| Grenades you can carry | 4 in total, of which at most 2 flashbangs |

At the side swap everything resets: money returns to $800, equipment is removed and the loss counters start again.

## Round end money

Every player on the team receives the same team award.

| Outcome | Team award per player |
|---|---|
| Win by eliminating the other team | $3,250 |
| Terrorists win by bomb explosion | $3,500 |
| Counter-Terrorists win by defusing | $3,500 |
| Counter-Terrorists win because time ran out | $3,250 |
| Terrorists lose after planting (bomb defused) | Loss bonus plus $600 |
| Any other loss | Loss bonus |

Individual awards come on top: $300 to the player who plants the bomb and $300 to the player who defuses it. Since July 2025, each Counter-Terrorist also receives $50 for every Terrorist eliminated during the round.

One rule we could not confirm in the game files: community guides consistently state that Terrorists who are still alive when the round timer runs out receive no loss bonus. We believe it is correct, but the configuration we checked does not show it, so treat it as widely reported rather than verified.

## The loss bonus ladder

The loss bonus is what keeps a losing team in the game. It is driven by a counter with these settings in the current build: base $1,400, plus $500 per step, counter starts each half at 1, maximum 4.

| Loss counter after the round | Loss bonus |
|---|---|
| 1 | $1,900 |
| 2 | $2,400 |
| 3 | $2,900 |
| 4 or more | $3,400 |

Because the counter starts at one, the first loss of a half already pays $1,900, and a counter of zero ($1,400) is only reached by winning enough rounds to push it back down.

Two details matter in practice:

1. **Winning lowers the counter by one; it does not reset it.** A team that lost four in a row, wins one and loses again still receives $2,900 or more, not the minimum.
2. **The counter is per team, not per player.** Everyone gets the same amount.

The [economy calculator](/cs2-economy-calculator) tracks the counter for you and shows what both teams can afford next round.

## Kill rewards

| Weapon group | Kill reward | Exceptions |
|---|---|---|
| Rifles, including the SSG 08 | $300 | AWP: $100 |
| Pistols | $300 | None. The CZ75-Auto was raised to $300 in April 2024 |
| SMGs (MAC-10, MP9, MP7, MP5-SD, UMP-45, PP-Bizon) | $600 | P90: $300 |
| Shotguns (Nova, MAG-7, Sawed-Off) | $900 | XM1014: $600 |
| Machine guns | $300 | |
| Grenades | $300 | |
| Zeus x27 | $100 | |
| Knife | $1,500 | |

Killing a teammate costs $300.

## What a full buy costs

Prices from the current weapon data:

| Item | Price |
|---|---|
| AK-47 | $2,700 |
| M4A4 / M4A1-S | $2,900 |
| AWP | $4,750 |
| Galil AR / FAMAS | $1,800 / $1,950 |
| Kevlar / Kevlar and helmet | $650 / $1,000 |
| Defuse kit | $400 |
| Smoke / Flashbang / HE | $300 / $200 / $300 |
| Molotov / Incendiary | $400 / $500 |

A Terrorist with an AK-47, full armour, a smoke, two flashbangs and a Molotov spends $4,800. A Counter-Terrorist with an M4, full armour, a kit, a smoke, two flashbangs and an incendiary spends $5,500. Those two totals are the reference points for nearly every buy decision. The [buy round planner](/cs2-buy-round-planner) works out loadouts for other budgets.

## Deciding what kind of round to play

Teams usually describe a round with one of four words.

| Call | Meaning | Typical situation |
|---|---|---|
| Full buy | Rifles, full armour and utility for everyone | Everyone has roughly $4,800 (T) or $5,500 (CT) or more |
| Eco or save | Buy little or nothing | Buying now would leave you unable to full buy next round |
| Force buy | Spend everything on the best available equipment | The round is critical, or saving would not get you to a full buy anyway |
| Half buy | Spend only what still leaves a full buy next round | You have spare money above next round's requirement |

A simple test for the decision, at the start of each round:

1. Look at your money and add the loss bonus you will get if you lose this round.
2. If that total covers a full buy next round even after buying now, buy.
3. If not, and one saved round gets the team to a full buy, save together.
4. If saving would not get you there either, or it is the last round of the half, force.

The most common mistake in matchmaking is not a wrong call but a split one: two players buy, three save, and the team plays two half-equipped rounds instead of one weak and one strong. Agree in the freeze time and follow the call even if you would have chosen differently.

## Habits that save money

- **Drop for teammates.** A player with $8,000 buying a rifle for one with $2,000 is worth more than a spare grenade.
- **Decide early whether to save your weapon.** When a round is clearly lost, surviving with a rifle saves its full price next round. Remember the reported rule about Terrorists surviving on time.
- **Mind the last rounds of a half.** Money does not carry over the side swap, so spend it in round 12.

Buy binds make the mechanical part faster. The [buy binds generator](/cs2-buy-binds-generator) writes them for you.
`,
  faq: [
    { q: "How does the loss bonus work in CS2?", a: "Each team has a loss counter. A lost round pays $1,400 plus $500 for each step on the counter, up to $3,400. Losing raises the counter by one and winning lowers it by one, so a single win no longer resets it completely. Each half starts with the counter at one, which is why losing the pistol round pays $1,900." },
    { q: "How much money do you get for a kill in CS2?", a: "$300 for rifles, pistols and machine guns, $600 for most SMGs, $900 for most shotguns, $100 for the AWP and the Zeus, and $1,500 for the knife. The P90 pays $300 and the XM1014 pays $600. These are the competitive values in the current game files." },
    { q: "What is the maximum money in CS2?", a: "$16,000 in competitive modes. Overtime uses a separate start value of $10,000." },
    { q: "Do Counter-Terrorists get money when a Terrorist dies?", a: "Yes. Since July 2025 each CT receives a $50 team award for every Terrorist eliminated in a round, in addition to the usual win or loss money." },
  ],
  sources: [
    { label: "CS2 competitive game mode config, live build: round and team cash values (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/cfg/gamemode_competitive.cfg" },
    { label: "CS2 weapon data, live build: prices and kill awards (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata" },
    { label: "CS2 release notes, 16 July 2025: CT team award per eliminated Terrorist", url: "https://store.steampowered.com/news/app/730/view/529852487375519749" },
    { label: "CS2 release notes, 23 May 2024: planted-but-defused award and price changes", url: "https://store.steampowered.com/news/app/730/view/4177730135016140040" },
    { label: "CS2 release notes, 25 April 2024: kill reward changes for Zeus, CZ75-Auto and XM1014", url: "https://store.steampowered.com/news/app/730/view/4202497395513061959" },
    { label: "Valve: Your Time is Now, 31 August 2023 (24-round regulation, overtime)", url: "https://store.steampowered.com/news/app/730/view/3644028846252008595" },
  ],
  relatedTools: ["cs2-economy-calculator", "cs2-buy-round-planner", "cs2-buy-binds-generator", "cs2-round-timers"],
  relatedGuides: ["cs2-utility-basics", "cs2-premier-mode-and-cs-rating-explained", "how-to-review-your-own-cs2-demos"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
