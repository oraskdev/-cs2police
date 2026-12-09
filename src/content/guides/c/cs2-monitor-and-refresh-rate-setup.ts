import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-monitor-and-refresh-rate-setup",
  title: "Set Up Your Monitor for CS2: Refresh Rate and Brightness",
  description: "Make sure your monitor really runs at 144, 240 or 360 Hz in CS2: Windows refresh rate, the in-game Refresh Rate row, cables, brightness and Boost Player Contrast.",
  category: "settings",
  summary: "A high refresh rate monitor only helps if Windows, the cable and CS2 all agree on the rate. Set the refresh rate in Windows first, then pick the same value in Settings > Video > Refresh Rate, and check that your frame cap is high enough to use it. After that, set brightness so dark corners are readable without washing out the image.",
  body: `## Step 1: set the refresh rate in Windows

New monitors often run at 60 Hz until you change it. Open Windows' display settings, select the monitor, open the advanced display settings and choose the highest refresh rate listed. If the rate you paid for is missing, the cable or port is the likely limit (step 3).

## Step 2: set it in CS2

Open **Settings > Video**. The display rows are:

| Row | What to choose |
|---|---|
| **Display Mode** | Fullscreen, Fullscreen Windowed or Windowed. See [alt-tab and fullscreen problems](/guides/fix-cs2-alt-tab-and-fullscreen-problems) for the differences |
| **Aspect Ratio** | Normal 4:3, Widescreen 16:9 or Widescreen 16:10. Most monitors are 16:9 |
| **Resolution** | Your monitor's native resolution unless you deliberately play stretched |
| **Refresh Rate** | The same rate you set in Windows |

Click **Apply Changes**. If the screen goes black or shows "out of range" after a change, our [fullscreen guide](/guides/fix-cs2-alt-tab-and-fullscreen-problems) explains how to recover with launch options.

If you want to play at 4:3, the [stretched resolution guide](/guides/cs2-stretched-resolution-guide) and the [resolution calculator](/cs2-resolution-calculator) cover the details, including GPU scaling.

## Step 3: cables and ports

Refresh rate is limited by the connection. A monitor may support 240 Hz on DisplayPort but only 144 Hz on its HDMI port, or only at a lower resolution. Check the monitor's manual for which input supports which rate. Plug the cable into the graphics card, not into the motherboard's video output, on a desktop PC with a separate graphics card; otherwise the integrated graphics drives the screen.

## Step 4: make sure CS2 can use the rate

Refresh rate and frame rate are different things. A 240 Hz monitor shows up to 240 new frames per second, but only if the game produces them. Two things commonly hold it back:

- The \`fps_max\` variable defaults to 120. Raise **Maximum FPS In Game** under **Settings > Video > Advanced Video** from the main menu.
- Your PC may not hold that frame rate on busy rounds. Our [hardware FPS estimator](/cs2-hardware-fps-estimator) and guide to [the best settings for FPS](/guides/best-cs2-settings-for-fps) help you get there.

## Step 5: adaptive sync

G-Sync and FreeSync let the monitor follow the game's frame rate, which removes tearing without the full delay of V-Sync. CS2's Frame Pacing group shows an **NVIDIA G-Sync** row that reports whether it is active. Enable adaptive sync in the monitor's menu and in your graphics driver first. Our [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2) explains how it combines with V-Sync and the latency settings.

## Step 6: brightness and visibility

- **Brightness** in **Settings > Video** changes the game's image brightness. The underlying variable, \`r_fullscreen_gamma\`, defaults to 2.2 and accepts values from 1 to 4. The slider is inverted: a brighter setting means a lower gamma value, and the menu shows 2.0 as 100%. Set it so you can see into dark corners on a bright map without the image looking grey.
- **Boost Player Contrast** in Advanced Video is meant to make players stand out from the background. Valve's own video settings recommendations on Steam Support are a good reference for what each option costs.
- Monitor features such as "black equaliser" brighten shadows at the monitor level. They are legal and work outside the game too, but they can make the whole picture look flat.

## Step 7: confirm it works

Run the [refresh rate test](/cs2-refresh-rate-test) in your browser; it estimates the rate your browser is receiving, which is a quick check that Windows is set correctly. In game, turn on the performance display to see your frame rate, as explained in [showing FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2).
`,
  faq: [
    { q: "Why is my 144 Hz monitor running at 60 Hz in CS2?", a: "Windows is usually still set to 60 Hz, or the cable or port cannot carry the higher rate. Set the rate in Windows, then choose it under Settings > Video > Refresh Rate." },
    { q: "Do I need FPS above my refresh rate?", a: "Not necessarily. You need enough frames to use the refresh rate. Remember that fps_max defaults to 120, which limits a 144 Hz or faster monitor." },
    { q: "What does the Brightness setting change in CS2?", a: "It sets r_fullscreen_gamma, which defaults to 2.2 and ranges from 1 to 4. It changes the game image, not the monitor's backlight." },
  ],
  sources: [S.settingsVideo, S.convars, S.videoRecs, S.frameSettings],
  relatedTools: ["cs2-refresh-rate-test", "cs2-resolution-calculator", "cs2-fps-cap-calculator", "cs2-hardware-fps-estimator"],
  relatedGuides: ["cs2-video-settings-explained", "fix-cs2-input-lag", "cs2-stretched-resolution-guide"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
