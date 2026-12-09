import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-mouse-feels-wrong",
  title: "CS2 Mouse Feels Off? Fix Sensitivity, Accel and Lag",
  description: "If your mouse feels too fast, slow, floaty or inconsistent in CS2, check sensitivity, DPI, m_yaw, sensitivity_y_scale, joystick input and frame pacing in that order.",
  category: "troubleshooting",
  summary: "CS2 has only three mouse options in the menu: Mouse Sensitivity, Zoom Sensitivity Multiplier and Reverse Mouse. There is no raw input or mouse acceleration setting in the live build. When aim feels wrong, the cause is usually a changed DPI, an edited console value such as m_yaw or sensitivity_y_scale, or low and uneven frame rates rather than a hidden setting.",
  body: `## What CS2 actually has

The **Settings > Keyboard / Mouse** page in the current build has three mouse rows:

| Setting | Console variable | Default and range |
|---|---|---|
| Mouse Sensitivity | \`sensitivity\` | 1.25, from 0.0001 to 8 |
| Zoom Sensitivity Multiplier | \`zoom_sensitivity_ratio\` | 1, from 0.01 to 3 |
| Reverse Mouse | \`mouse_inverty\` | Off |

The variables \`m_rawinput\`, \`m_customaccel\` and \`m_mouseaccel1\`, familiar from CS:GO, are not in the CS2 console variable list. Guides that tell you to change them are out of date, and typing them does nothing.

## Step 1: check your DPI

Your effective sensitivity is your in-game sensitivity multiplied by your mouse's DPI. If your mouse software reset to a different DPI, or you pressed a DPI button on the mouse by accident, the game will feel faster or slower with no setting changed.

- Open your mouse's software and confirm the DPI.
- Check whether the mouse has several DPI stages and which one is active.
- Use the [eDPI calculator](/edpi-calculator) to compare with what you had before, and the [cm/360 calculator](/cm-360-calculator) to compare in physical distance.

## Step 2: check the console values

Some configs found online change values that are not in the menu:

- \`m_yaw\` and \`m_pitch\` both default to 0.022. Changing them alters horizontal or vertical sensitivity separately, which is mostly done for stretched resolutions. If yours are different and you did not mean it, set both back to 0.022.
- \`sensitivity_y_scale\` defaults to 1 and runs from 0 to 2. Anything other than 1 makes vertical movement faster or slower than horizontal.

Open the console and type each name on its own to see its current value. Our guide to [enabling the console](/guides/how-to-enable-the-cs2-console) explains how. If an autoexec sets these values, fix them there too, or they will come back next launch.

## Step 3: rule out Windows and mouse software

CS2 has no setting that uses Windows' pointer speed or Enhance Pointer Precision, and players widely report that neither changes in-game aim. You can check this yourself: change the Windows pointer speed, then measure your cm/360 in a practice map. Mouse software, however, sits below the game and can matter:

- Turn off "angle snapping", "lift-off" tweaks or smoothing features in the mouse software if you are unsure what they do.
- Disable any acceleration features in the mouse software itself.
- Check the polling rate. Our [polling rate test](/mouse-polling-rate-test) shows what your mouse is actually reporting.

## Step 4: joystick input

Since 29 May 2024, CS2 ignores joystick input by default; Valve's release notes say \`-joy\` restores it. If you have \`-joy\` in your launch options and a controller, wheel or flight stick plugged in, a drifting stick can move your view slightly. Remove \`-joy\` unless you use a controller.

## Step 5: frame rate and frame pacing

A mouse that feels "floaty" or "heavy" is often a frame rate problem. Low frame rates, uneven frame times and V-Sync all add delay between moving the mouse and seeing the result.

1. Turn on the game's performance display and watch frame times while you play. See [showing FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2).
2. If frame times jump around, work through [fixing stuttering and FPS drops](/guides/fix-cs2-stuttering-and-fps-drops).
3. If you use V-Sync, read our guide to [reducing input lag](/guides/fix-cs2-input-lag) before deciding whether to keep it.

## Step 6: did you change surface or mouse?

A new mouse pad, a worn pad, or a different mouse with a different sensor changes how aim feels even at the same numbers. That is not a setting problem. Give yourself a few sessions to adjust before changing sensitivity.

## Coming from another game?

Sensitivity numbers do not transfer directly between games. Use the [sensitivity converter](/cs2-sensitivity-converter) to get a matching CS2 value, then fine-tune from there. Our guide to [choosing your sensitivity](/guides/how-to-choose-your-cs2-sensitivity) explains the method.
`,
  faq: [
    { q: "Does CS2 have raw input?", a: "There is no raw input setting in CS2 and m_rawinput is not in the live console variable list, so there is nothing to turn on." },
    { q: "Is there mouse acceleration in CS2?", a: "The game has no mouse acceleration option. If you feel acceleration, check your mouse software and make sure no tool is adding it." },
    { q: "Why does my vertical sensitivity feel different?", a: "Check sensitivity_y_scale and m_pitch in the console. Their defaults are 1 and 0.022; different values change vertical speed." },
    { q: "Does Windows pointer speed affect CS2?", a: "CS2 has no option that uses it, and players report no effect in game. If in doubt, change it and measure your cm/360 in a practice map." },
  ],
  sources: [S.settingsKbMouse, S.convars, S.joystick],
  relatedTools: ["cs2-sensitivity-converter", "edpi-calculator", "mouse-polling-rate-test", "cm-360-calculator"],
  relatedGuides: ["how-to-choose-your-cs2-sensitivity", "fix-cs2-input-lag", "how-to-enable-the-cs2-console"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
