import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-enable-the-cs2-console",
  title: "How to Enable and Open the CS2 Developer Console",
  description: "Turn on the CS2 developer console, choose the key that opens it, make it open at launch, and learn the first commands worth knowing. Works with any keyboard layout.",
  category: "settings",
  summary: "Open Settings > Game and set Enable Developer Console to Yes. Then press the ~ key (the key left of 1 on a US keyboard) to open it. If that key does nothing, bind the console to another key under Settings > Keyboard / Mouse > Toggle Console, or add -console to your launch options.",
  body: `## Turn it on

1. Start CS2 and open **Settings** (the gear icon).
2. Choose the **Game** tab.
3. Set **Enable Developer Console** to **Yes**.
4. Press the console key. On a US keyboard that is the \`~\` key, left of the 1 key and below Esc.

The setting is stored as \`con_enable\`, which is off by default in the current build. Once it is on, it stays on.

## The key does not work

The default key depends on your keyboard layout. On many European layouts the key in that position produces a different character (^, ½, ö, \` and others), and the game may not see it as the console key. Two fixes:

- **Rebind it.** Open **Settings > Keyboard / Mouse**, find **Toggle Console** in the UI section and press the key you want, for example F1 or the key left of 1 on your keyboard. The command behind it is \`toggleconsole\`.
- **Use the console line.** Type \`bind "F1" "toggleconsole"\` once the console is open from the menu, which you can do by launching with \`-console\` (below).

## Open it automatically at launch

Add \`-console\` to the launch options:

1. In your Steam library, right-click **Counter-Strike 2** and choose **Properties**.
2. On the **General** tab, type \`-console\` in **Launch Options**.
3. Start the game. The console is open on the main menu.

The Game settings tab then shows **Launched With Developer Console**. This option is mostly useful if the key never works or you want to watch for errors at startup.

## First commands worth knowing

| Command | What it does |
|---|---|
| \`help fps_max\` | Shows the description of a command or setting |
| \`find sensitivity\` | Lists commands whose name or description contains the text |
| \`clear\` | Empties the console window |
| \`status\` | Shows the server you are on and the players in it |
| \`disconnect\` | Leaves the current server |
| \`host_writeconfig\` | Saves your current settings right away |
| \`exec autoexec\` | Runs a .cfg file from the game's cfg folder |
| \`key_listboundkeys\` | Lists every key that has a bind |

Typing part of a name shows suggestions; press Tab or the arrow keys to pick one. A setting typed without a value shows its current value and default.

All of the above exist in the current build's command list. For everything else, our [console command reference](/commands) lists each verified command with its default and whether it needs cheats.

## Cheat-protected commands

Some commands, such as \`noclip\`, \`sv_infinite_ammo\` and \`setpos\`, only work on a server where \`sv_cheats 1\` is set. That means a private match you host yourself, not matchmaking. If a command answers with a message about cheats, that is why. The [practice config generator](/cs2-practice-config-generator) builds a ready-made set of practice commands for your own server. The setting belongs to that server only, so it never follows you into an online match.

## Is using the console allowed?

Yes. The console is a standard part of the game and Valve added the option to enable it in the settings menu. Typing commands is not cheating and cannot get you banned. What matters is what you run: binds that automate several movement or attack actions at once are ignored by the game since August 2024, as described in our [key bind guide](/guides/how-to-bind-keys-in-cs2).
`,
  faq: [
    { q: "Why does the console key not open the console in CS2?", a: "Either Enable Developer Console is off under Settings > Game, or your keyboard layout does not send the expected key. Rebind Toggle Console under Settings > Keyboard / Mouse to a key you can press." },
    { q: "Can I get banned for using the CS2 console?", a: "No. The console is a normal game feature you enable in the settings. Commands that would give an advantage are cheat-protected and only work on servers with sv_cheats enabled." },
    { q: "How do I open the console at launch?", a: "Add -console to Counter-Strike 2's launch options in Steam under Properties > General." },
  ],
  sources: [S.convars, S.commands, S.settingsGame, S.settingsKbMouse, S.launchOptions],
  relatedTools: ["cs2-console-commands", "cs2-keybind-generator", "cs2-practice-config-generator"],
  relatedGuides: ["how-to-bind-keys-in-cs2", "how-to-create-a-cs2-autoexec", "cs2-launch-options-that-still-work"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
