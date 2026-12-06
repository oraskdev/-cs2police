import type { Guide } from "../types";

export const guide: Guide = {
  slug: "how-to-practice-in-cs2",
  title: "How to Practice in CS2: Practice Mode, Commands, Routine",
  description: "How to practice in CS2: the built-in Practice options, console commands that still exist, map guides for grenades, and a short pre-match routine.",
  category: "gameplay",
  summary: "Start a private match from Play > Practice and switch on Grenade Camera, Infinite Ammo and Infinite Warmup; that covers most needs without a single console command. For more control, enable cheats on your own server with sv_cheats 1 and use commands such as noclip, bot_place and sv_rethrow_last_grenade. Then practise one thing at a time for a few minutes, not everything at once.",
  body: `## Practice mode without commands

CS2 has a practice setup built into the menu, and it is the right place to start.

1. Open **Play** and select **Practice**.
2. Choose the game mode and the map.
3. In the **Options** panel, switch on what you need.
4. Start the match.

The four options, with what their in-game tooltips say:

| Option | Effect |
|---|---|
| Grenade Camera | Shows a picture-in-picture preview of where a grenade will land and highlights its path with a glowing trail |
| Infinite Ammo | Weapons never consume ammunition and never need to reload |
| Infinite Warmup | The match stays in permanent warmup and no bots join |
| Enable Map Guides | Loads the map guide chosen in the dropdown, and forces on Infinite Warmup, Infinite Ammo and Grenade Camera |

Two more facts from the release notes: since April 2024 you can practise with friends in your party, and since March 2026 friends can join a Practice or Workshop session that is already running when your party is open.

## Map guides: the quickest way to learn grenades

Map guides are annotations placed in the world: a marker where to stand, a target where to aim, and a note on how to throw. Valve introduced them in late 2024 and has expanded them since.

- **Starter guides.** Valve provides official starter guides for the Active Duty maps.
- **Workshop guides.** Community authors publish guides on the Steam Workshop, and the Practice options have a button to visit it.
- **In matches.** Since March 2026, map guides can also be used during the first five rounds of a half in Competitive and Retakes, in a more limited form.

To use one, enable **Enable Map Guides**, pick a guide from the dropdown and start the match. Walk to a marker, line up as shown and throw. With the Grenade Camera on, the preview shows where the grenade will land before you release it, including the result of a jump throw while you hold the jump key.

One caution: after the animation update of April 2026 Valve noted that some line-ups, particularly on slopes, may have changed. If an older line-up misses, check it against a current guide.

## When you need console commands

The menu options cover grenades and aim warm-up. For custom scenarios you will want the console. Enable it under **Settings > Game > Enable Developer Console**.

Most practice commands are cheat-protected, which sounds worse than it is: it means they only work when the server has cheats enabled, and you can only do that on a server you control.

\`sv_cheats 1\`

Every command below was checked against the live build dated 30 November 2026.

### Match setup

| Command | Effect | Needs cheats |
|---|---|---|
| \`mp_warmup_end\` | Ends warmup immediately | No |
| \`mp_warmup_pausetimer 1\` | Stays in warmup indefinitely | No |
| \`mp_restartgame 1\` | Restarts the match after one second | No |
| \`mp_freezetime 0\` | Removes the freeze at round start | No |
| \`mp_roundtime_defuse 60\` | Sets round length in minutes; 60 is the maximum | No |
| \`mp_buytime 9999\` | Lets you buy for the whole round | No |
| \`mp_buy_anywhere 1\` | Lets both teams buy outside buy zones | No |

### Movement and grenades

| Command | Effect | Needs cheats |
|---|---|---|
| \`noclip\` | Fly through the map | Yes |
| \`god\` | Take no damage | Yes |
| \`sv_infinite_ammo 1\` | Never run out of ammunition | Yes |
| \`sv_rethrow_last_grenade\` | Throws the last grenade again, so you can watch it from the other side | Yes |
| \`sv_grenade_trajectory_prac_pipreview 1\` | Landing preview window | No |
| \`sv_grenade_trajectory_prac_trailtime 4\` | Trail duration in seconds, 0 to 8 | No |
| \`sv_showimpacts 1\` | Shows client and server bullet impact points | No |
| \`ammo_grenade_limit_total 5\` | Carry more grenades at once | No |

### Bots

| Command | Effect | Needs cheats |
|---|---|---|
| \`bot_kick\` | Removes all bots | No |
| \`bot_add_t\`, \`bot_add_ct\` | Adds a bot to a team | No |
| \`bot_difficulty\` | 0 easy, 1 normal, 2 hard, 3 expert | No |
| \`bot_place\` | Places a bot where you are pointing | Yes |
| \`bot_stop 1\` | Freezes bots in place | Yes |
| \`bot_crouch 1\` | Makes bots crouch | Yes |

Put the commands you use in a file called \`practice.cfg\` in the same folder as your [autoexec](/guides/how-to-create-a-cs2-autoexec) and run it with \`exec practice\`. The [practice config generator](/cs2-practice-config-generator) builds that file from the commands above, and the [console command reference](/commands) explains each one.

## What to practise

Practice time is most useful when it has one target. Three areas cover nearly everything.

### 1. Crosshair placement

Walk through a map alone and keep your crosshair where a head would appear at each corner. No shooting is needed. This is the highest-value habit in the game and costs five minutes.

### 2. First bullets and bursts

Stand at a medium distance from a wall, with \`sv_showimpacts 1\` if you like, and fire single shots, then bursts of two or three, resetting between them. Add longer sprays only once short bursts land where you aim. Then repeat while stopping from a strafe, because in matches you are rarely standing still beforehand.

### 3. Grenades

Learn a small set per map: one smoke for each bomb site approach you use, one flash you can throw for a teammate, one Molotov for a common hiding spot. The [utility basics guide](/guides/cs2-utility-basics) explains what each grenade is for. Three line-ups you can throw under pressure are worth more than thirty you half remember.

## A fifteen-minute routine before you queue

| Minutes | Activity |
|---|---|
| 0 to 3 | Crosshair placement walk on the map you expect to play |
| 3 to 8 | Single shots and short bursts on a wall, then on bots with \`bot_stop 1\` |
| 8 to 12 | Your three grenades for each side of that map, twice each |
| 12 to 15 | A few minutes of deathmatch or the [aim trainer](/cs2-aim-trainer) to get used to moving targets |
`,
  faq: [
    { q: "How do I start a practice match in CS2?", a: "Open Play, choose Practice, pick a map and set the options you want (Grenade Camera, Infinite Ammo, Infinite Warmup, Enable Map Guides) before starting. The match runs on your own PC, and since April 2024 friends in your party can join it." },
    { q: "Is using sv_cheats 1 in a practice match bannable?", a: "No. sv_cheats is a server setting, and it only works on a server you control, such as your own practice match. It cannot be enabled on official matchmaking servers, so the commands it unlocks do nothing there." },
    { q: "What happened to sv_grenade_trajectory?", a: "It is not in the current build. The practice replacements are sv_grenade_trajectory_prac_pipreview for the picture-in-picture landing preview and sv_grenade_trajectory_prac_trailtime for the trail, both switched on by the Grenade Camera option." },
    { q: "What are map guides?", a: "Map guides are in-game annotations that mark positions and grenade line-ups on a map. Valve ships starter guides for the Active Duty maps, community guides are available through the Workshop, and you load them with the Enable Map Guides option in Practice." },
  ],
  sources: [
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "CS2 console command dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/commands.txt" },
    { label: "CS2 English strings: Practice option names and tooltips (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "CS2 release notes, 18 March 2026: map guides in Competitive, starter guides, friends in Practice", url: "https://store.steampowered.com/news/app/730/view/532126482488623360" },
    { label: "CS2 release notes, 13 November 2024: map guides and jump-throw preview", url: "https://store.steampowered.com/news/app/730/view/4458095069430284352" },
    { label: "CS2 release notes, 25 April 2024: practice with your party", url: "https://store.steampowered.com/news/app/730/view/4202497395513061959" },
    { label: "Leetify: CS2 practice commands (secondary source)", url: "https://leetify.com/blog/best-cs2-practice-commands" },
  ],
  relatedTools: ["cs2-practice-config-generator", "cs2-aim-trainer", "aim-accuracy-tracker", "cs2-console-commands"],
  relatedGuides: ["cs2-utility-basics", "how-to-create-a-cs2-autoexec", "cs2-map-callouts-how-to-learn-them"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
