import type { Guide } from "../types";

export const guide: Guide = {
  slug: "how-to-create-a-cs2-autoexec",
  title: "How to Create a CS2 Autoexec: Location, Setup and Commands",
  description: "How to create a CS2 autoexec: the correct cfg folder, how to make sure it runs, what belongs in the file and which CS:GO commands no longer exist.",
  category: "settings",
  summary: "A CS2 autoexec is a plain text file named autoexec.cfg in the game\\csgo\\cfg folder of your install, containing one console command per line. Put only settings you want re-applied at every launch in it, add +exec autoexec to your launch options if it does not run on its own, and remove CS:GO-era commands such as cl_interp, cl_updaterate and net_graph, which no longer exist or can no longer be set.",
  body: `## What an autoexec is for

CS2 saves most of your settings by itself. An autoexec is useful for the rest: binds you want to keep under version control, a handful of variables you like to set explicitly, and aliases. Because it is a text file, you can also back it up, share it and compare it against an older copy with the [config diff tool](/cs2-config-diff).

It is not a performance tool. Nothing in a config file unlocks hidden speed, and most "FPS config" files circulating online are lists of CS:GO commands that CS2 ignores.

## Create the file

1. In your Steam library, right-click Counter-Strike 2 and choose **Manage > Browse local files**.
2. Open \`game\`, then \`csgo\`, then \`cfg\`. The full path ends in \`Counter-Strike Global Offensive\\game\\csgo\\cfg\`.
3. Create a new text file and name it \`autoexec.cfg\`. Turn on file extensions in your file manager first, so you do not end up with \`autoexec.cfg.txt\`.
4. Open it with any plain text editor and add one command per line. Lines starting with \`//\` are comments.
5. Save, start the game and open the console.

Enable the console under **Settings > Game > Enable Developer Console** if you have not already.

## Make sure it runs

Type this in the console:

\`exec autoexec\`

If the game reports that it could not read the file, the name or folder is wrong. If it runs without complaint, your file is fine.

CS2 normally executes \`autoexec.cfg\` from that folder at launch. If yours does not, or you want to be certain, open the game's Properties in Steam and add this to **Launch Options**:

\`+exec autoexec\`

A simple way to prove the file loaded is to end it with a line such as \`echo autoexec loaded\` and look for that text in the console after starting the game.

## What belongs in it

Good candidates are settings that have a console variable and that you want identical on every PC you play on:

| Group | Examples that exist in the current build |
|---|---|
| Mouse | \`sensitivity\`, \`zoom_sensitivity_ratio\` |
| Viewmodel | \`viewmodel_fov\`, \`viewmodel_offset_x\`, \`viewmodel_offset_y\`, \`viewmodel_offset_z\`, \`cl_prefer_lefthanded\` |
| Radar and HUD | \`cl_radar_scale\`, \`cl_radar_always_centered\`, \`cl_hud_radar_scale\`, \`hud_scaling\`, \`cl_hud_color\` |
| Crosshair | \`cl_crosshairstyle\`, \`cl_crosshair_length\`, \`cl_crosshair_thickness\`, \`cl_crosshair_gap\` and the colour variables |
| Telemetry | \`cl_hud_telemetry_frametime_show\`, \`cl_hud_telemetry_ping_show\` |
| Audio | \`volume\`, \`snd_voipvolume\`, the music volume variables |
| Binds | \`bind\`, one action per key |
| Frame cap | \`fps_max\` |

Two notes on that table. First, \`fps_max\` can no longer be changed while you are connected to a server (since August 2025), so an autoexec that runs at launch is a sensible place for it. Second, the crosshair variables were renamed in September 2026; see the [crosshair settings guide](/guides/cs2-crosshair-settings-guide) before pasting an old block.

If you would rather not type any of this, the [autoexec generator](/cs2-autoexec-generator) builds a file from only the variables present in the current build, and the [keybind generator](/cs2-keybind-generator) writes the bind lines.

### Should you end with host_writeconfig?

\`host_writeconfig\` saves the current values into the game's own config. Some players put it on the last line so that the autoexec values become the stored ones. It is optional. Leave it out if you use the file for temporary experiments you do not want written back.

## CS:GO commands that no longer work

We checked the following names against the variable and command lists of the live build (30 November 2026). If your file contains them, delete the lines.

| Old line | Status in CS2 |
|---|---|
| \`cl_interp\` and \`cl_interp_ratio\` tweaks | \`cl_interp\` is now a read-only command that reports the value. Valve removed the ability to set it on 7 February 2024 and pointed to the Buffering to smooth over packet loss setting instead. \`cl_interp_ratio\` still exists, but its description says it is controlled by \`cl_net_buffer_ticks\` and should not be modified directly |
| \`cl_updaterate\`, \`cl_cmdrate\` | Not present |
| \`net_graph\` | Not present. Use the Telemetry settings |
| \`cq_netgraph\` | Deleted on 15 February 2024 in favour of \`cl_hud_telemetry_serverrecvmargin_graph_show\` |
| \`cl_righthand\` | Not present. Use \`cl_prefer_lefthanded\` and the \`switchhands\` command |
| \`cl_bob_lower_amt\`, \`cl_bobamt_lat\` and the other \`cl_bob\` lines | Not present |
| \`cl_viewmodel_shift_left_amt\`, \`cl_viewmodel_shift_right_amt\` | Not present |
| \`m_rawinput\`, \`m_customaccel\` | Not present |
| \`mat_queue_mode\`, \`cl_forcepreload\`, \`r_dynamic\` | Not present |
| \`cl_crosshairgap\`, \`cl_crosshaircolor\`, \`cl_crosshairusealpha\`, \`cl_crosshair_outlinethickness\` | Not present since the September 2026 crosshair rebuild |

Valve also noted at launch that several legacy audio variables that never had an effect in CS2 were removed. An unknown command in a config does no harm beyond a line of red text in the console, but it makes the file harder to reason about, so it is worth cleaning up.

## Binds: one action per key

On 19 August 2024 Valve changed how binds work. A bind that contains more than one of a listed set of movement and attack commands (jump, duck, attack, attack2, forward, back, left, right, reload, use and others) is ignored by default. The setting that restores the old behaviour, \`cl_allow_multi_input_binds\`, is cheat-protected, so it only works on a server with cheats enabled.

In practice that means:

- Jump-throw binds and null-binds copied from old configs do nothing on official servers.
- Single-action binds, buy binds, \`toggle\` and \`alias\` still work. Aliases gained sub-tick accuracy in October 2023.
- Hardware features that automate counter-strafing can get you kicked from a match on Valve servers, according to the same release notes.

For the full list of what a command does and whether it needs cheats enabled, see the [console command reference](/commands).

## Keeping it tidy

1. Group lines under comments (mouse, viewmodel, binds) so you can find things later.
2. Keep practice-only commands in a separate file such as \`practice.cfg\` and run it with \`exec practice\` when needed. Our guide to [practising in CS2](/guides/how-to-practice-in-cs2) lists what to put there.
3. After a large update, run the file through the [config diff tool](/cs2-config-diff) against a fresh copy and read the console for unknown-command messages.
4. Back the file up somewhere outside the game folder.
`,
  faq: [
    { q: "Where is the CS2 autoexec folder?", a: "Inside your Steam library at steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\cfg. The game folder still carries the Global Offensive name. The older csgo\\cfg folder next to the game folder is not read by CS2." },
    { q: "Why is my CS2 autoexec not working?", a: "The usual causes are the wrong folder, a hidden .txt extension (autoexec.cfg.txt), or commands that no longer exist. Type exec autoexec in the console: if the game says it could not read the file, the location or name is wrong; if it runs, add +exec autoexec to your launch options." },
    { q: "Do jump-throw binds still work in an autoexec?", a: "No. Since 19 August 2024 binds that combine more than one movement or attack command are ignored by default, and the variable that re-enables them is cheat-protected. Valve made jump throws consistent without a bind instead." },
    { q: "Can an autoexec get me banned?", a: "A config file only runs console commands the game already offers, so it is not a cheat. What Valve does act on is input automation on official servers, which is why multi-action binds were disabled. Keep binds to one action per key." },
  ],
  sources: [
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "CS2 console command dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/commands.txt" },
    { label: "CS2 release notes, 7 February 2024: cl_interp can no longer be changed", url: "https://store.steampowered.com/news/app/730/view/4064004735507957799" },
    { label: "CS2 release notes, 15 February 2024: cq_netgraph deleted, Telemetry added", url: "https://store.steampowered.com/news/app/730/view/6856237235656946987" },
    { label: "CS2 release notes, 19 August 2024: multi-input binds ignored", url: "https://store.steampowered.com/news/app/730/view/6500469346429581891" },
    { label: "DMarket: CS2 autoexec guide (folder path)", url: "https://dmarket.com/blog/cs2-autoexec-guide/" },
  ],
  relatedTools: ["cs2-autoexec-generator", "cs2-config-diff", "cs2-keybind-generator", "cs2-console-commands"],
  relatedGuides: ["cs2-launch-options-that-still-work", "cs2-crosshair-settings-guide", "how-to-practice-in-cs2"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
