import type { Guide } from "../types";

export const guide: Guide = {
  slug: "how-to-choose-your-cs2-sensitivity",
  title: "How to Choose Your CS2 Sensitivity: eDPI, cm/360 and Zoom",
  description: "How to choose a CS2 sensitivity you can keep: what eDPI and cm/360 mean, a simple test routine, zoom sensitivity and the mistakes worth avoiding.",
  category: "settings",
  summary: "There is no correct CS2 sensitivity, only one that lets you both turn comfortably on your mousepad and stop precisely on a target. Work in cm/360 (the distance your mouse travels for a full turn) rather than the raw slider number, test with a simple turn and micro-adjustment routine, then stop changing it. We do not recommend copying a pro player's number, because it was chosen for their desk, mouse and arm.",
  body: `## The three numbers that describe a sensitivity

The slider in **Settings > Keyboard / Mouse > Mouse Sensitivity** means nothing without your mouse's DPI. To compare settings, or to move them between games and mice, use one of these instead.

| Term | Definition | Why it is useful |
|---|---|---|
| DPI | Counts your mouse reports per inch of movement, set in the mouse software | The hardware half of the equation |
| eDPI | DPI multiplied by in-game sensitivity | One number to compare two CS2 players |
| cm/360 | Centimetres of mouse travel for one full turn in game | Comparable across games and independent of how you reached it |

CS2 turns the view by 0.022 degrees per mouse count at sensitivity 1 (the \`m_yaw\` value in the current build). That gives a fixed formula:

\`cm/360 = (360 x 2.54) / (DPI x sensitivity x 0.022)\`

For example, 800 eDPI works out at roughly 51.9 cm for a full turn, however you split it between DPI and sensitivity. The [eDPI calculator](/edpi-calculator) and [cm/360 calculator](/cm-360-calculator) do the arithmetic, and the [mouse DPI converter](/mouse-dpi-converter) gives the sensitivity that keeps your cm/360 identical after a DPI change.

## What a sensitivity has to let you do

Two tasks pull in opposite directions:

- **Large movements.** You need to be able to turn to check a corner behind you without lifting the mouse several times or running off the pad.
- **Small movements.** You need to be able to stop on a head at long range and correct by a few pixels without overshooting.

A lower sensitivity (more cm/360) makes small corrections easier and large turns more work. A higher one does the reverse. The right value is the one where neither task feels like a fight on your desk, with your mousepad and the way you hold the mouse. That is why a number copied from someone else rarely fits.

## A routine for finding yours

1. **Fix the hardware side first.** Choose a DPI and leave it. Turn off any acceleration or "angle snapping" style features in your mouse software so that the same hand movement always gives the same turn.
2. **Start from where you are.** If you already play, note your current cm/360. If you are new, the default sensitivity of 1.25 at your mouse's DPI is as good a starting point as any.
3. **Turn test.** Load a practice match (see [how to practice in CS2](/guides/how-to-practice-in-cs2)). Place the mouse at one comfortable edge of your pad and swipe to the other edge. If you cannot turn at least 180 degrees in one comfortable swipe, raise the sensitivity a little.
4. **Stop test.** Stand at long range from a small mark on a wall. Flick to it from different starting points and note whether you tend to overshoot or fall short. Consistent overshooting suggests the sensitivity is too high for you; shaky, slow corrections suggest the same; falling short and running out of pad suggest too low.
5. **Adjust in small steps.** Change by around ten percent at a time, not by half. Large jumps tell you nothing because everything feels wrong for the first hour.
6. **Lock it.** Once both tests feel acceptable, keep the value for several weeks. Aim improves through repetition at one setting. The [aim trainer](/cs2-aim-trainer) and [aim accuracy tracker](/aim-accuracy-tracker) are useful for seeing a trend over many sessions rather than judging on one bad evening.

## Zoom sensitivity

**Zoom Sensitivity Multiplier** sits directly under Mouse Sensitivity and maps to \`zoom_sensitivity_ratio\`, with a range of 0.01 to 3 and a default of 1. The variable's own description calls it an additional scale factor applied when the field of view is zoomed in.

In practice the game already slows the mouse in proportion to the narrower field of view when you scope, and the multiplier scales that result. At 1, a scoped flick covers a similar distance on screen to an unscoped one, but it is not an exact match at every zoom level, which is why some players settle slightly below 1. The [zoom sensitivity calculator](/cs2-zoom-sensitivity-calculator) shows the scoped cm/360 for a given multiplier so that you can compare values with a number instead of a feeling.

If you rarely use scoped weapons, leave it at 1 and move on.

## Things that change how sensitivity feels

- **Resolution and aspect ratio.** Changing them does not change how far you turn per centimetre. A stretched 4:3 image does make the same turn look faster horizontally, because the picture is widened afterwards. See the [stretched resolution guide](/guides/cs2-stretched-resolution-guide).
- **Frame rate and latency.** Low or uneven frame rates make any sensitivity feel imprecise. Sort that out before blaming the number.
- **Mousepad size.** A small pad forces a higher sensitivity. If you keep running out of space, a larger pad may be a better fix than a faster setting.
- **Reverse Mouse** and the left or right hand viewmodel options live on the same settings page. They are preferences, not aim settings.

## Commands, and CS:GO commands that are gone

| Command | Status in the current build |
|---|---|
| \`sensitivity\` | Present. Default 1.25, maximum 8 |
| \`zoom_sensitivity_ratio\` | Present. Default 1, range 0.01 to 3 |
| \`m_yaw\`, \`m_pitch\` | Present, both 0.022. Leave them alone unless you know exactly why you are changing them |
| \`m_rawinput\` | Not present |
| \`m_customaccel\` | Not present |

Setting \`sensitivity\` in an [autoexec](/guides/how-to-create-a-cs2-autoexec) is a handy way to carry the exact value between computers, since the slider only shows two decimals.

## Converting from another game

Because cm/360 is a physical distance, it carries across games. Measure it in the game you are coming from, then use the [sensitivity converter](/cs2-sensitivity-converter) to get the CS2 value that produces the same distance. Treat the result as a starting point: field of view differs between games, so the same cm/360 can still feel a little faster or slower until you adapt.

## Mistakes worth avoiding

1. **Changing sensitivity after a bad game.** Variance in your results is far larger than the effect of a five percent change.
2. **Copying a professional's setting.** It was tuned for their equipment and years of habit. We do not publish pro settings for that reason.
3. **Comparing slider values without DPI.** Always compare eDPI or cm/360.
4. **Tuning in an empty map only.** A setting that feels fine on a wall can feel different under pressure, so confirm it in real matches before deciding.
`,
  faq: [
    { q: "What is eDPI in CS2?", a: "eDPI is mouse DPI multiplied by the in-game sensitivity. It lets two players with different DPI compare settings: 400 DPI at sensitivity 2.0 and 800 DPI at 1.0 are both 800 eDPI and turn the same distance per centimetre of mouse movement." },
    { q: "What is the default CS2 sensitivity?", a: "The sensitivity variable defaults to 1.25 in the current build. The settings slider runs from 0.1 to 8, and the console accepts values down to 0.0001." },
    { q: "Is there a raw input or mouse acceleration command in CS2?", a: "The CS:GO variables m_rawinput and m_customaccel are not present in the current CS2 build, so there is nothing to set in a config. If your aim feels inconsistent, check your mouse software and operating system pointer settings rather than looking for a game command." },
    { q: "Should my AWP sensitivity match my rifle sensitivity?", a: "That is what the Zoom Sensitivity Multiplier is for. The default of 1 is a reasonable starting point; lower it if you overshoot when scoped and raise it if scoped flicks fall short. Change it in small steps and give each value a few sessions." },
  ],
  sources: [
    { label: "CS2 console variable dump, live build: sensitivity, zoom_sensitivity_ratio, m_yaw (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "CS2 keyboard and mouse settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_kbmouse.xml" },
    { label: "CS2 English strings incl. setting names (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
  ],
  relatedTools: ["cs2-sensitivity-converter", "edpi-calculator", "cm-360-calculator", "cs2-zoom-sensitivity-calculator"],
  relatedGuides: ["cs2-crosshair-settings-guide", "how-to-practice-in-cs2", "cs2-stretched-resolution-guide"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
