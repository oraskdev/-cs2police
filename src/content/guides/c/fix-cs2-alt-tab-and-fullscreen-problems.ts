import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-alt-tab-and-fullscreen-problems",
  title: "Fix CS2 Alt-Tab, Minimising and Fullscreen Problems",
  description: "Fix CS2 minimising on alt-tab, opening on the wrong monitor, flickering black when switching windows, or a resolution that will not stick, via Display Mode.",
  category: "troubleshooting",
  summary: "CS2 has three display modes: Fullscreen, Fullscreen Windowed and Windowed. Fullscreen gives the game exclusive control of the screen, which is why switching away flickers or minimises it. If you alt-tab a lot or use two monitors, Fullscreen Windowed usually behaves better; if the game opens on the wrong screen or resolution, the -fullscreen, -windowed, -w and -h launch options get you back into the menu.",
  body: `## The three display modes

Open **Settings > Video** and look at **Display Mode**. The options are:

| Mode | What it means | Alt-tab behaviour |
|---|---|---|
| **Fullscreen** | The game takes over the display at the resolution you choose | Switching away can flicker, blank the screen briefly or minimise the game |
| **Fullscreen Windowed** | A borderless window that covers the whole screen | Fast switching; other windows can appear on top |
| **Windowed** | A normal window with a border | Fast switching; useful for troubleshooting |

None of these is "wrong". Fullscreen is the most common choice for competitive play because it lets you use a resolution different from your desktop, such as a stretched 4:3 resolution. Stretched resolutions can look different depending on the display mode and your GPU's scaling setting; our [stretched resolution guide](/guides/cs2-stretched-resolution-guide) explains the details.

## Problem: the game minimises or the screen goes black when I alt-tab

That is how exclusive fullscreen works: Windows has to switch the display mode back to the desktop and then to the game again. Two things help:

1. **Use Fullscreen Windowed** if you switch windows often. Switching is instant because there is no mode change.
2. **Match the resolution and refresh rate to your desktop** if you stay on Fullscreen. If the game runs at the same resolution and refresh rate as Windows, the switch is quicker and less likely to flicker.

Notifications and overlays that pop up on top of the game can also steal focus and minimise it. See our guide to [overlay problems](/guides/fix-cs2-overlay-and-notification-problems).

## Problem: no sound after alt-tab

The setting **Play Audio When Game In Background** under **Settings > Audio** mutes the game when it loses focus. That is intended. Set it to **Yes** if you want sound while the game is in the background.

## Problem: the game opens on the wrong monitor

Windows starts fullscreen games on the main display. Set the monitor you play on as the main display in Windows' display settings, then restart CS2. If that is not practical, switch to **Fullscreen Windowed** or **Windowed**, drag the window to the right screen, and switch back.

## Problem: the game opens at a resolution you cannot use

If you chose a resolution or refresh rate your monitor cannot show, the screen may go black or show "out of range". Steam's support page on launch settings for video problems describes the recovery path:

1. In Steam, right-click Counter-Strike 2 and open **Properties > General**.
2. In **Launch Options**, type \`-windowed -w 1280 -h 720\`.
3. Start the game, set a resolution that works under **Settings > Video**, and click **Apply Changes**.
4. Remove the launch options again so they do not override your setting next time.

\`-fullscreen\` does the opposite of \`-windowed\` if the game keeps opening in a window. Our [launch options guide](/guides/cs2-launch-options-that-still-work) lists which options still work.

## Problem: the resolution or display mode does not save

Settings are written when you click **Apply Changes** and the game exits normally. If they reset every time, see [fixing settings that do not save](/guides/fix-cs2-settings-not-saving). A leftover \`-w\`, \`-h\`, \`-fullscreen\` or \`-windowed\` in your launch options will also override the menu every launch.

## Problem: the mouse leaves the game on a second monitor

In Fullscreen Windowed and Windowed modes the game is one window among others, so a click on the second screen, for example while a menu is open, moves focus away from the game. If this happens during play, switch to Fullscreen and test again.

## Which mode should I use?

If you never alt-tab, use Fullscreen. If you constantly switch to a browser or voice app, try Fullscreen Windowed for a few sessions and see whether you notice any difference. Measure rather than guess: the [frame time calculator](/cs2-frame-time-calculator) helps you compare the numbers from the in-game performance display.
`,
  faq: [
    { q: "Why does CS2 minimise when I alt-tab?", a: "In Fullscreen mode the game has exclusive control of the display, so switching away changes the display mode. Use Fullscreen Windowed if you switch windows often." },
    { q: "How do I fix CS2 opening on the wrong monitor?", a: "Make the monitor you play on the main display in Windows, then restart the game. Fullscreen games open on the main display." },
    { q: "How do I reset the CS2 resolution if the screen is black?", a: "Add -windowed -w 1280 -h 720 to the launch options in Steam, start the game, choose a working resolution under Settings > Video, then remove the launch options." },
    { q: "Is Fullscreen Windowed worse for performance?", a: "It depends on the system. Measure your frame times in both modes rather than relying on general advice." },
  ],
  sources: [S.settingsVideo, S.displayLaunch, S.launchOptions, S.settingsAudio],
  relatedTools: ["cs2-launch-options", "cs2-resolution-calculator", "cs2-frame-time-calculator"],
  relatedGuides: ["cs2-video-settings-explained", "cs2-launch-options-that-still-work", "cs2-stretched-resolution-guide"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
