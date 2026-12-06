import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-stretched-resolution-guide",
  title: "CS2 Stretched Resolution Guide: 4:3 Setup and Trade-Offs",
  description: "How to set up a stretched resolution in CS2 on NVIDIA, AMD and Intel graphics, what 4:3 stretched really changes, and the field of view you give up.",
  category: "settings",
  summary: "Stretched resolution means choosing a 4:3 (or 16:10) resolution in CS2 and letting the graphics driver scale it to fill a widescreen monitor. Player models look wider, but you see less to each side, and the game is not easier in any measurable way that we can source. The game only chooses the aspect ratio; whether you get stretching or black bars is decided by a scaling setting in your NVIDIA, AMD or Intel driver.",
  body: `## What "stretched" means

CS2's **Aspect Ratio** setting offers three shapes: Normal 4:3, Widescreen 16:9 and Widescreen 16:10. Most monitors are 16:9. If you pick a 4:3 resolution on such a monitor, the picture has to be fitted to a wider panel, and there are two ways to do it:

- **Black bars.** The image keeps its shape and the unused sides of the screen stay black.
- **Stretched.** The image is pulled sideways to fill the whole panel.

The game does not decide between the two. Your graphics driver, or sometimes the monitor itself, does. That is the part most setup problems come from.

## What it changes, and what it does not

| Aspect | 4:3 stretched compared with native 16:9 |
|---|---|
| Horizontal field of view | Narrower: 90 degrees instead of about 106 |
| Vertical field of view | Unchanged |
| Player models on screen | Wider, because the whole image is widened by a third |
| Horizontal movement on screen | Faster by the same factor, for models and for your own turns |
| Hitboxes and weapon accuracy | Unchanged. They are computed in the game world, not on your screen |
| Mouse turn per centimetre | Unchanged |
| Image sharpness | Lower, since fewer pixels are spread over the same panel |
| HUD and radar | Wider and closer to the centre |

The field of view figures follow from the way the game keeps the vertical view fixed and widens it with the aspect ratio, starting from 90 degrees at 4:3. The [stretched resolution calculator](/cs2-stretched-resolution-calculator) shows the numbers for any resolution, including 16:10 (about 100 degrees).

The honest summary is that stretched trades peripheral vision and sharpness for larger-looking targets. Whether that helps is personal. There is no measurement from Valve or any other primary source showing that it improves results, and we will not claim one. Black bars give the same narrower view without the widening, which a few players prefer for the undistorted image.

## Step 1: set the game

1. Open **Settings > Video**.
2. Set **Display Mode** to **Fullscreen**. In the windowed modes the game follows your desktop resolution, so driver scaling has nothing to scale.
3. Set **Aspect Ratio** to **Normal 4:3**.
4. Choose a **Resolution** from the filtered list. The [resolution calculator](/cs2-resolution-calculator) lists the pixel count of each choice.
5. Press **Apply Changes**.

If the picture now fills the screen, your driver is already set to stretch. If you see black bars, continue with the step for your graphics hardware.

## Step 2: set the driver scaling

### NVIDIA

1. Open the **NVIDIA Control Panel** and go to **Display > Adjust desktop size and position**.
2. On the **Scaling** tab choose **Full-screen**. The other modes are Aspect ratio (black bars), No scaling (a small centred image) and Integer scaling.
3. Under **Perform scaling on**, choose **GPU** if the Display option gives you bars anyway. Some monitors apply their own aspect handling.
4. Apply.

### AMD

1. Open **AMD Software** and go to the display settings.
2. Enable **GPU Scaling**.
3. Set **Scaling Mode** to **Full panel**. Preserve aspect ratio gives black bars and Center shows the image unscaled in the middle.

### Intel

1. Open the **Intel Graphics Command Center** and select the display.
2. Intel's documentation notes that the Centered, Stretched and Maintain Aspect Ratio options only appear when the display is set to a resolution other than the recommended one. Select the lower resolution first if you do not see them.
3. Choose **Stretched**.

### Laptops and monitors

On laptops with two graphics chips, the internal screen is often driven by the integrated one, so the scaling setting may be in the Intel or AMD integrated graphics software rather than the discrete card's panel. Some monitors also have an aspect setting in their on-screen menu (often called "Full", "Aspect" or "1:1") that overrides the driver.

## Things to fix afterwards

- **Crosshair.** Since the September 2026 rebuild, crosshair sizes are in pixels and rescale with resolution, and a stretched image widens the vertical bars. Re-check yours after changing resolution; the [crosshair settings guide](/guides/cs2-crosshair-settings-guide) explains the pixel rules and the [crosshair generator](/cs2-crosshair-generator) previews them.
- **Sensitivity.** Leave it alone at first. Your turn distance per centimetre has not changed; only the on-screen speed looks different. Give it a few sessions before adjusting.
- **HUD position.** The **HUD Edge Positions** tab in the Video settings moves HUD elements in or out if they sit awkwardly at the new shape.
- **Refresh rate.** After switching resolution, confirm the **Refresh Rate** row still shows your monitor's maximum. Lower resolutions sometimes default to a lower rate.
- **Alt-tabbing.** In exclusive fullscreen at a non-native resolution, switching to the desktop makes the monitor change modes, which takes a moment. That is the cost of driver scaling. The alternative is to set your Windows desktop to the 4:3 resolution and play in Fullscreen Windowed, which stretches everything on the desktop as well.

## Performance

A 4:3 resolution such as 1280x960 has fewer pixels than 1920x1080, so the graphics card has less to draw. If the graphics card is what limits your frame rate, you should see a gain; if the CPU is the limit, expect little. The reasoning, and a way to test which case applies to you, is in [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps). We do not publish frame rate figures.

## Should you use it?

Try it for a week if you are curious, and judge on comfort: can you see targets clearly, and do you miss the side view? If you notice opponents appearing "from nowhere" at the edges more often, that is the narrower field of view. Many strong players use native 16:9, many use 4:3, and neither group is wrong. The option that you stop thinking about is the right one.
`,
  faq: [
    { q: "Does stretched resolution make enemies easier to hit in CS2?", a: "Models are drawn wider on screen, but they also move across the screen faster, and hitboxes in the game world do not change. We know of no primary source that measures an accuracy benefit, so treat it as a preference rather than an advantage." },
    { q: "Why do I get black bars instead of a stretched image?", a: "Because the graphics driver is set to preserve the aspect ratio. Change the scaling mode to full-screen (NVIDIA), Full panel (AMD) or Stretched (Intel), and make sure the game is in Fullscreen display mode." },
    { q: "How much field of view do I lose with 4:3 in CS2?", a: "At 4:3 the horizontal field of view is 90 degrees. At 16:9 it is about 106 degrees and at 16:10 about 100 degrees, so 4:3 shows roughly 16 degrees less from side to side than 16:9. Vertical view is the same." },
    { q: "Will stretched resolution increase my FPS?", a: "A 4:3 resolution usually has fewer pixels than your monitor's native one, which reduces graphics card load. If your CPU is the limiting part, the difference may be small. We do not quote numbers because they depend on your hardware." },
  ],
  sources: [
    { label: "CS2 video settings menu layout, live build: aspect ratio options (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_video.xml" },
    { label: "NVIDIA Control Panel Help: Adjust Desktop Size and Position, scaling modes", url: "https://www.nvidia.com/content/Control-Panel-Help/vLatest/en-us/mergedProjects/nvdsp/To_scale_my_desktop_-_Windows_Vista_and_later.htm" },
    { label: "AMD Support DH3-019: How to configure GPU Scaling in AMD Software", url: "https://www.amd.com/en/resources/support-articles/faqs/DH3-019.html" },
    { label: "Intel Support 000057700: scaling options in the Intel Graphics Command Center", url: "https://www.intel.com/content/www/us/en/support/articles/000057700/graphics.html" },
  ],
  relatedTools: ["cs2-stretched-resolution-calculator", "cs2-resolution-calculator", "cs2-crosshair-generator", "cs2-fps-optimizer"],
  relatedGuides: ["cs2-video-settings-explained", "best-cs2-settings-for-fps", "cs2-crosshair-settings-guide"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
