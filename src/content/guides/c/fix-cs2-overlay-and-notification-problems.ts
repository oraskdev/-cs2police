import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-overlay-and-notification-problems",
  title: "Fix CS2 Overlay Problems: Steam, Discord and Game Bar",
  description: "Fix the Steam overlay not opening in CS2, or overlays and pop-ups that steal focus, cost FPS or trigger Trusted mode warnings. Covers Steam, Discord and Game Bar.",
  category: "troubleshooting",
  summary: "Overlays draw on top of the game, and several can run at once: Steam's, Discord's, Windows Game Bar and GPU software. They are the usual cause of pop-ups that minimise CS2, Shift+Tab doing nothing, or Trusted mode blocking something. Keep the overlays you use, turn the rest off, and never start a new one in the middle of a match.",
  body: `## Know what is running

Before changing anything, list the overlays on your PC. Typical ones are:

- **Steam overlay**, opened with Shift+Tab by default.
- **Discord overlay**, if you enabled it in Discord.
- **Xbox Game Bar** in Windows, opened with Win+G.
- **GPU software overlays**, such as the NVIDIA app or AMD Software, which can show performance figures or record clips.
- **Monitoring tools** that draw FPS counters or temperatures on screen.

Each one hooks into the way the game draws frames. One is rarely a problem; four at once makes problems much more likely.

## Problem: the Steam overlay does not open

1. Check that it is turned on: **Steam > Settings > In Game > Enable the Steam Overlay while in-game**.
2. Check the per-game setting: right-click Counter-Strike 2 in your library, open **Properties > General** and make sure the overlay option is on.
3. Check the shortcut in **Steam > Settings > In Game**. If you changed it, Shift+Tab will not work.
4. Restart Steam and the game. The overlay only attaches when the game starts.
5. Close other overlays and test again. Two overlays fighting over the same frame are a common cause.

Steam's support page on the Community Overlay describes the overlay and its settings.

## Problem: pop-ups and notifications minimise the game

A notification that takes focus can pull CS2 out of fullscreen. Turn off what you do not need while playing:

- In Windows, turn on **Do not disturb** or set up a focus rule so notifications stay hidden while you play.
- In Steam, adjust which notifications appear in game under **Steam > Settings > Notifications**.
- In Discord and other chat apps, turn off pop-up notifications for games.

If the game still minimises, try **Fullscreen Windowed** under **Settings > Video**. Our guide to [alt-tab and fullscreen problems](/guides/fix-cs2-alt-tab-and-fullscreen-problems) explains the difference.

## Problem: a Trusted mode or third-party software warning

CS2 runs in Trusted mode by default and blocks software that tries to load itself into the game. Some overlays and capture tools work that way. If you see a warning, the game blocked the overlay, not your account. Our [Trusted mode guide](/guides/cs2-secure-mode-and-trusted-launch-errors) explains what to do. The short version: close the program, restart CS2 and only use overlays that work without being loaded into the game.

Steam Support warns that starting incompatible software after CS2 has launched can disconnect you from a match. Start the overlays you want before launching the game, not during a competitive match.

## Problem: overlays cost frames or cause stutter

An overlay that draws every frame, especially a monitoring overlay with many graphs, adds work. Test without it:

1. Close every overlay except Steam's.
2. Play a few rounds of a bot match and note your frame rate and frame times with the game's own performance display. Our guide to [showing FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2) explains how.
3. Turn your overlays back on one at a time and compare.

You do not need a third-party FPS counter: CS2's built-in telemetry display shows frame rate and frame times without hooking into the game.

## Recording overlays

Recording features in GPU software and Windows Game Bar run alongside the game. If you want to record, Steam's own Game Recording is another option; see [how to record CS2 gameplay](/guides/how-to-record-cs2-gameplay).

## What not to do

- Do not use crosshair overlays or anything that changes game files. These are blocked in Trusted mode and are not worth the risk.
- Do not install "FPS boost" tools that inject into the game.
- Do not run several recording tools at once.
`,
  faq: [
    { q: "Why does Shift+Tab not open the Steam overlay in CS2?", a: "The overlay is turned off in Steam's In Game settings or the game's Properties, the shortcut was changed, or another overlay is interfering. Restart Steam and the game after changing it." },
    { q: "Can overlays get me banned in CS2?", a: "Normal overlays such as Steam's do not. Software that loads itself into the game is blocked by Trusted mode; tools that change game files or draw a crosshair should not be used." },
    { q: "Do I need a third-party FPS counter for CS2?", a: "No. The game's built-in telemetry display shows frame rate and frame times without an extra overlay." },
  ],
  sources: [S.overlay, S.trusted, S.interfere, S.telemetry],
  relatedTools: ["cs2-fps-optimizer", "cs2-frame-time-calculator", "cs2-launch-options"],
  relatedGuides: ["cs2-secure-mode-and-trusted-launch-errors", "fix-cs2-alt-tab-and-fullscreen-problems", "how-to-show-fps-and-network-stats-in-cs2"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
