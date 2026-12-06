import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-launch-options-that-still-work",
  title: "CS2 Launch Options That Still Work (and the Dead Ones)",
  description: "Which CS2 launch options still work, which CS:GO ones are dead, how to set them in Steam, and why none of them is a documented FPS boost.",
  category: "optimization",
  summary: "Only a handful of launch options are worth using in CS2: -console, +exec autoexec, a +fps_max value and, if you need them, display options such as -fullscreen or -windowed. Popular CS:GO entries like -tickrate 128, -d3d9ex, +cl_forcepreload 1 and +mat_queue_mode 2 do nothing, because the things they controlled no longer exist. No launch option has a documented FPS gain in CS2, so we do not promise one.",
  body: `## How to set launch options

Steam Support describes the procedure the same way for every game:

1. Open your Steam **Library**.
2. Right-click **Counter-Strike 2** and choose **Properties**.
3. On the **General** tab, find **Launch Options**.
4. Type the options, separated by spaces, and close the window.

Two kinds of entry exist. Options that start with a dash, such as \`-console\`, are switches read by the engine at startup. Entries that start with a plus, such as \`+fps_max 240\`, are ordinary console commands that the game runs as it loads. Anything you can type in the console can be written with a plus sign, which is also why most of them are better kept in an [autoexec](/guides/how-to-create-a-cs2-autoexec) file.

## How we sorted this list

Valve does not publish a list of CS2 launch options. We therefore separate three levels of confidence:

- **Confirmed by Valve.** Mentioned in release notes or Steam Support.
- **Confirmed by the build.** A plus-command whose variable exists in the console variable dump of the live build (30 November 2026).
- **Community-reported.** Repeated by players and third-party sites, with no primary source. We label these and make no promise.

## Options worth using

| Option | What it does | Confidence |
|---|---|---|
| \`-console\` | Opens the developer console when the game starts. The same thing can be enabled permanently under Settings > Game | Listed by Steam Support as a general Source option; community-reported for CS2 |
| \`+exec autoexec\` | Runs your autoexec.cfg at startup | \`exec\` is a command in the live build |
| \`+fps_max 0\` (or a number) | Sets the frame rate limit before you reach the menu. 0 means no limit | Variable exists in the live build |
| \`-fullscreen\`, \`-windowed\` | Forces a display mode, useful when the game opens on the wrong setting and you cannot reach the menu | Listed by Steam Support as general Source options |
| \`-w\` and \`-h\` with a number | Forces a resolution width and height, again mainly for recovering from a bad setting | Listed by Steam Support as general Source options |
| \`-joy\` | Restores joystick input, which CS2 has ignored by default since 29 May 2024 | Valve release notes |

A note on \`+fps_max\`: since the 14 August 2025 update the cap cannot be changed while you are connected to a server. Setting it at launch, in the autoexec or with the **Maximum FPS In Game** slider in the main menu all achieve the same thing. The variable's default is 120, so players who never touched it are capped.

## Community-reported options, with caveats

| Option | Claim | What we can say |
|---|---|---|
| \`-vulkan\` | Uses the Vulkan renderer instead of Direct3D 11 on Windows | Community-reported; Valve has not documented it for Windows. The live build does contain Vulkan renderer variables, so the renderer exists, but whether it performs better depends on hardware. Test before keeping it |
| \`-novid\` | Skips the intro video | Not confirmed for CS2. Harmless |
| \`-high\` | Raises process priority | Not confirmed. No documented benefit, and raising priority can starve other software such as voice chat |
| \`-threads\` with a number | Sets the number of worker threads | Not confirmed. The game manages its own threading; a wrong value could make things worse |
| \`-refresh\` or \`-freq\` with a number | Forces the refresh rate | Listed by Steam Support for older Source games. In CS2, use the Refresh Rate row in Settings > Video instead |
| \`-nojoy\` | Disables joystick support | Redundant. Joystick input has been off by default since May 2024 |

On 2 October 2024 Valve's release notes stated that support for command line options intended for development purposes only had been removed. The notes did not list which ones. The practical lesson is that an option that worked in a 2023 video may be silently ignored now, and that an ignored option produces no error.

## CS:GO options that are dead

These still appear in copy-and-paste lists. Each refers to something that is not in CS2.

| Old option | Why it does nothing |
|---|---|
| \`-tickrate 128\` | Official CS2 servers run 64 ticks per second according to Steam Support, with sub-tick input on top. See [sub-tick explained](/guides/cs2-sub-tick-explained) |
| \`-d3d9ex\`, \`-dxlevel\` | CS2 runs on Source 2, which does not use DirectX 9 |
| \`+cl_forcepreload 1\` | Variable not present in the live build |
| \`+mat_queue_mode 2\` | Variable not present in the live build |
| \`+cl_updaterate 128\`, \`+cl_cmdrate 128\` | Variables not present in the live build |
| \`+cl_interp 0\`, \`+cl_interp_ratio 1\` | \`cl_interp\` can no longer be set (since 7 February 2024); the ratio is controlled by the buffering setting |
| \`+r_dynamic 0\` | Variable not present in the live build |

Unknown options do not break anything. They simply clutter the field, and they make it harder to work out what is causing a problem later.

## A minimal set

If you want a line to paste, this is all most players need:

\`-console +exec autoexec\`

Add \`+fps_max\` with your chosen cap if you do not set it elsewhere. Everything else belongs in the settings menu, where the game stores it and where a tooltip explains it. The [launch options tool](/cs2-launch-options) builds a line from the confirmed entries and explains each one.

## What to do instead for performance

Launch options became popular in an era when they exposed engine switches that the menu did not. In CS2 the levers that matter are in the menu:

1. Work through the video options in [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps), measuring each change.
2. Set a frame cap and the latency options described in the [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2).
3. Update graphics drivers and close background software, the first steps in Steam Support's own performance article.

## Troubleshooting with launch options

Launch options are still useful as a recovery tool:

- **Black screen or out-of-range resolution after a settings change.** Add \`-windowed -w 1280 -h 720\`, start the game, fix the video settings, then remove the options.
- **Checking whether an option is the problem.** Clear the field completely and start the game. If the issue disappears, add entries back one at a time.
- **Autoexec not loading.** Add \`+exec autoexec\` and end the file with an \`echo\` line so you can see it in the console.
`,
  faq: [
    { q: "Do launch options increase FPS in CS2?", a: "Not in any way Valve has documented. Options such as -high and -threads are widely repeated, but we could not find a primary source showing a benefit, and Valve removed support for development-only command line options in October 2024. Video settings and drivers matter far more." },
    { q: "Does -tickrate 128 work in CS2?", a: "No. Steam Support states that Counter-Strike 2 uses 64 ticks per second, and Valve's sub-tick system is designed so that moving and shooting do not depend on tick rate. There is no client option that changes this on official servers." },
    { q: "How do I remove all CS2 launch options?", a: "In your Steam library, right-click Counter-Strike 2, choose Properties, and on the General tab clear the Launch Options field. The change applies the next time the game starts." },
    { q: "Is -novid still needed?", a: "We could not confirm from a primary source that it changes anything in CS2. It is harmless, but there is no reason to keep it." },
  ],
  sources: [
    { label: "Steam Support: Setting Game Launch Options", url: "https://help.steampowered.com/en/faqs/view/7D01-D2DD-D75E-2955" },
    { label: "CS2 release notes, 2 October 2024: development-only command line options removed", url: "https://store.steampowered.com/news/app/730/view/4674264042199559950" },
    { label: "CS2 release notes, 29 May 2024: joystick input ignored by default, -joy restores it", url: "https://store.steampowered.com/news/app/730/view/4176604868913554020" },
    { label: "CS2 release notes, 14 August 2025: fps_max locked while connected", url: "https://store.steampowered.com/news/app/730/view/657081807721726196" },
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "Steam Support: Source2 Telemetry HUD (64 ticks per second)", url: "https://help.steampowered.com/en/faqs/view/5E6F-5B36-5485-F6B9" },
    { label: "TurboSmurfs: CS2 launch options, tested list (secondary source)", url: "https://turbosmurfs.gg/article/cs2-launch-options" },
  ],
  relatedTools: ["cs2-launch-options", "cs2-autoexec-generator", "cs2-fps-optimizer", "cs2-console-commands"],
  relatedGuides: ["how-to-create-a-cs2-autoexec", "best-cs2-settings-for-fps", "cs2-sub-tick-explained"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
