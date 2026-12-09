import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-bind-keys-in-cs2",
  title: "How to Bind Keys in CS2: Menu, Console and Rules",
  description: "Bind and unbind keys in CS2 from the settings menu or the console, list your binds, reset them, and learn which multi-action binds the game now ignores.",
  category: "settings",
  summary: "Most binds can be set in Settings > Keyboard / Mouse by clicking an action and pressing a key. For anything the menu does not list, open the console and type bind \"key\" \"command\". Since 19 August 2024 a bind that combines several movement or attack actions is ignored on normal servers, so jump-throw and null-bind scripts no longer work.",
  body: `## Binding from the settings menu

1. Open **Settings > Keyboard / Mouse**.
2. Find the action, for example **Smoke Grenade** in the weapon section or **Push To Talk** in the communication section.
3. Click the key box next to it and press the key or mouse button you want.
4. To clear a bind, click the box and press the key again or use the clear option shown.

The menu covers movement, every weapon and grenade slot, buy menu, scoreboard, radio wheels, player ping, voice and the console. Binds set here are saved with your account settings.

## Binding from the console

Open the console (see [how to enable the console](/guides/how-to-enable-the-cs2-console)) and use:

\`\`\`
bind "key" "command"
\`\`\`

Examples:

\`\`\`
bind "mouse4" "slot8"
bind "f" "+lookatweapon"
bind "MWHEELUP" "player_ping"
bind "c" "slot7"
\`\`\`

- Commands starting with \`+\` act while the key is held, and the matching \`-\` command runs on release.
- Key names are case-insensitive. Mouse buttons are \`mouse1\` to \`mouse5\`, the wheel is \`MWHEELUP\` and \`MWHEELDOWN\`, and keypad keys are \`KP_1\` and so on.
- Use quotes around the command if it contains spaces or semicolons.

## Checking and removing binds

| Command | Effect |
|---|---|
| \`bind "key"\` | Shows what the key is bound to |
| \`key_listboundkeys\` | Lists every bound key |
| \`unbind "key"\` | Removes the bind from one key |
| \`unbindall\` | Removes every bind, including movement. Use with care |

After \`unbindall\` you can restore defaults from the settings menu with the reset option at the top of the Keyboard / Mouse tab.

## What changed in August 2024

Valve's 19 August 2024 update changed how binds with several actions work. A bind that contains more than one of the movement and attack commands (such as jump, duck, attack, forward, back, left, right, reload or use) is ignored by default. The setting that restores the old behaviour, \`cl_allow_multi_input_binds\`, is cheat-protected, so it only works on your own server with cheats on.

What that means in practice:

- **Jump-throw binds** that combine \`+jump\` with \`-attack\` no longer work on official servers. Learn the timing by hand; Valve's map guides show the throw in game, and the release notes describe how jump throws are timed now.
- **Null binds and snap-tap style scripts** that release one direction when another is pressed are ignored.
- **Buy binds, slot binds, voice, ping and toggles** are unaffected, because each is a single non-movement action.
- **Aliases** still work, but an alias that runs several of the listed actions counts as a multi-input bind.

Hardware that automates counter-strafing is a separate matter: Valve's notes say it can get you kicked from official servers. Nothing on this site automates input.

## Useful single-action binds

- **Grenade slots.** Separate keys for smoke (\`slot8\`), flash (\`slot7\`), HE (\`slot6\`), Molotov or incendiary (\`slot10\`) and decoy (\`slot9\`) are faster than cycling with \`slot4\`.
- **Player ping** (\`player_ping\`) on a mouse button marks a spot for your team.
- **Inspect** (\`+lookatweapon\`) and **drop** (\`drop\`) each need one key; check where yours are in the menu before adding new binds, so you do not overwrite them.
- **Zeus** has its own slot (\`slot11\`), which saves cycling through your inventory.
- **Buy binds** buy an item with one key during freeze time. Our [buy binds generator](/cs2-buy-binds-generator) writes them with the correct item names.

The [keybind generator](/cs2-keybind-generator) lets you click a key on a keyboard picture, choose a valid action and copy the command, and warns you about binds that the game now ignores.

## Keeping binds across reinstalls

Menu binds are saved in your account settings in the Steam userdata folder; [config file locations](/guides/cs2-config-file-locations-and-backup) explains where. For a copy you control, put your bind lines in an [autoexec](/guides/how-to-create-a-cs2-autoexec).
`,
  faq: [
    { q: "Do jump-throw binds still work in CS2?", a: "Not on normal servers. Since 19 August 2024 binds that combine several movement or attack actions are ignored unless cl_allow_multi_input_binds is set, and that setting needs sv_cheats." },
    { q: "How do I see what a key is bound to?", a: "Type bind followed by the key name in the console, for example bind \"mouse4\". key_listboundkeys lists all bound keys." },
    { q: "How do I reset all my CS2 binds?", a: "Use the reset option at the top of Settings > Keyboard / Mouse. Avoid unbindall unless you mean it: it also removes movement keys." },
    { q: "Which slot is the smoke grenade in CS2?", a: "slot8 selects the smoke grenade, slot7 the flashbang, slot6 the HE grenade, slot9 the decoy and slot10 the Molotov or incendiary." },
  ],
  sources: [S.multiInput, S.commands, S.convars, S.settingsKbMouse],
  relatedTools: ["cs2-keybind-generator", "cs2-buy-binds-generator", "cs2-autoexec-generator"],
  relatedGuides: ["how-to-enable-the-cs2-console", "how-to-create-a-cs2-autoexec", "cs2-config-file-locations-and-backup"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
