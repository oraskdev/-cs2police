import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-crosshair-settings-guide",
  title: "CS2 Crosshair Settings Guide: Styles, Commands and Codes",
  description: "CS2 crosshair settings after the 2026 rebuild: all ten styles, the new pixel-based commands, share codes, and how to import or export a crosshair.",
  category: "settings",
  summary: "CS2's crosshair system was rebuilt on 22 September 2026: settings moved to a Crosshair/Scopes tab, length, thickness and gap are now measured in pixels, there are ten styles, and the default is the dynamic quadrant style. Share codes changed format a week later, so older codes may be rejected as invalid and need to be rebuilt by hand.",
  body: `## What changed in September 2026

If you learned crosshair settings before autumn 2026, most of what you remember needs updating. Three releases in nine days replaced the old system:

- **22 September 2026.** Crosshairs became resolution independent, a new **Crosshair/Scopes** tab appeared in Settings, new styles were added and the default changed to the style Valve calls Dynamic Quad.
- **23 September 2026.** Valve clarified that thickness and length are now in pixels, added a half-outline option and a static square style.
- **30 September 2026.** Outline colour became adjustable, the Static Quadrant style was added, negative gaps were allowed for the classic dynamic style, and the share code format changed to carry the new settings.

Everything below describes the system as it stands in the build dated 30 November 2026.

## Where the settings are

Open **Settings > Crosshair/Scopes**. The tab has four groups:

1. **Style Settings**: style, colour and transparency, outline, thickness, centre dot, length, gap, T style and follow recoil, plus options that only appear for certain styles.
2. **Crosshair Settings**: friendly fire warning, whose crosshairs you see while spectating, and bot crosshair behaviour.
3. **Grenade Line-up**: the extra reticle shown while holding each grenade type.
4. **Sniper Sights**: un-scope delay, scoped inaccuracy display, auto re-zoom and scope line thickness.

## The ten styles

The number in the first column is the value of \`cl_crosshairstyle\`. The menu names differ slightly from the variable's built-in description, so both are worth knowing.

| Value | Name in the settings menu | Behaviour |
|---|---|---|
| 0 | Dynamic Cross | Opens with movement and firing |
| 1 | Dynamic Circle | Circle that grows with inaccuracy |
| 2 | Dynamic Cross (Classic) | The older dynamic cross; the only style that uses the split distance settings |
| 3 | Static Circle | Fixed circle |
| 4 | Static Cross | Fixed cross that never moves |
| 5 | Dynamic Cross (Legacy/Shot Feedback) | Cross that reacts when you fire; the variable's own description calls it a static cross with shot feedback |
| 6 | Dot Only | Centre dot with no bars |
| 7 | Dynamic Quadrant | The default. Called Dynamic Quad in the release notes |
| 8 | Static Square | Fixed square |
| 9 | Static Quadrant | Fixed version of the quadrant shape |

Valve's notes say the new dynamic styles show the weapon's real spread and inaccuracy. The **Dynamic Spread Limit** slider caps how far they can open. That makes a dynamic style a useful training aid: it shows you the moment you are accurate again after stopping. Many players then move to Static Cross once the timing is learned. Neither choice is more "correct".

## Pixels, and why your crosshair changes size

Old values used an arbitrary scale that turned into different pixel counts at different resolutions. The new ones are literal. Valve's own example: for a crosshair 1 pixel wide, with 8 pixel bars and a 4 pixel gap, set thickness 1, length 8 and gap 4.

There is one twist. The game rescales the crosshair when the display resolution changes, so that it keeps the same proportion of the screen. A thickness of 2 set at 1280x720 becomes 4 at 2560x1440. Practical consequences:

- Set your resolution first and your crosshair second.
- A friend's values will look different on your screen if you play at a different resolution, even though the code imports correctly.
- If you play [stretched](/guides/cs2-stretched-resolution-guide), remember that the image is widened after the crosshair is drawn, so vertical bars look thicker than horizontal ones.

## Console commands

These are the main variables, with the ranges from the live build:

| Command | Range | Purpose |
|---|---|---|
| \`cl_crosshairstyle\` | 0 to 9 | Style, see table above |
| \`cl_crosshair_length\` | 0 to 255 | Bar length in pixels |
| \`cl_crosshair_thickness\` | 0 to 32 | Bar and circle thickness, minimum one pixel drawn |
| \`cl_crosshair_gap\` | -3840 to 3840 | Offset between centre and bars; negative values overlap |
| \`cl_crosshairdot\` | 0 or 1 | Centre dot |
| \`cl_crosshair_t\` | 0 or 1 | Hides the top bar |
| \`cl_crosshair_drawoutline\` | 0, 1, 2 | No outline, full outline, half outline |
| \`cl_crosshaircolor_r\`, \`_g\`, \`_b\`, \`_a\` | 0 to 255 | Colour and opacity |
| \`cl_crosshairoutline_r\` and siblings | 0 to 255 | Outline colour |
| \`cl_crosshair_dynamic_spread_limit\` | 0 to 255 | How far dynamic styles may spread |
| \`cl_crosshair_recoil\` | 0 or 1 | Crosshair follows predicted recoil |
| \`cl_crosshair_sniper_width\` | 1 or more | Scope line thickness |

Several CS:GO names are gone. \`cl_crosshairgap\`, \`cl_crosshaircolor\`, \`cl_crosshairusealpha\` and \`cl_crosshair_outlinethickness\` are not in the current build, and \`cl_crosshairsize\` and \`cl_crosshairthickness\` only survive as hidden leftovers. If your [autoexec](/guides/how-to-create-a-cs2-autoexec) still sets them, replace those lines. The full entries are in the [console command reference](/commands).

## Share codes: export and import

1. Open **Settings > Crosshair/Scopes**.
2. Press the button whose tooltip reads "Share or import a crosshair code". A **Share or Import** panel opens showing your current code.
3. To export, copy the code shown there.
4. To import, paste a code into the field and press **Import**. The game asks "Replace current crosshair?" before overwriting.

Copy your own code somewhere safe before importing someone else's, because an import replaces every style value at once.

Since the format change, the game can answer with "Invalid or old crosshair code". There is no converter in the client. The reliable fix is to rebuild the crosshair in the menu, using the pixel rules above, and export a new code. Our [crosshair generator](/cs2-crosshair-generator) and [crosshair code decoder](/cs2-crosshair-code-decoder) help you see what a set of values will look like before you commit to it.

## Choosing one that works

A crosshair only has to do two jobs: stay visible and stay out of the way.

1. **Colour.** Pick something that does not occur on the maps you play. Saturated green, cyan and magenta are common choices for that reason. Add an outline if it disappears against bright walls.
2. **Gap and dot.** Either leave the centre open with a small gap, or mark it with a dot. Doing both tends to hide a distant head.
3. **Size.** Small enough to see around at long range, large enough to find instantly after a flash. Test on a bright map and a dark one.
`,
  faq: [
    { q: "Why does my old CS2 crosshair code say invalid?", a: "Valve changed the share code format on 30 September 2026 so that it could carry the new settings, including scope dot scale and colour. The game now answers some older codes with the message “Invalid or old crosshair code”. Rebuild the crosshair in the Crosshair/Scopes tab and export a fresh code." },
    { q: "What is the default crosshair in CS2 now?", a: "Style 7, which the release notes call Dynamic Quad and the settings menu lists as Dynamic Quadrant. Valve says it better represents weapon accuracy. Choose Static Cross (style 4) if you want a crosshair that never moves." },
    { q: "Do crosshair commands still use the same numbers as CS:GO?", a: "No. Length, thickness and gap are now in pixels at the resolution you set them on, the variables were renamed (for example cl_crosshair_length), and the style numbers changed. Values copied from an older config will not look the same." },
    { q: "Does a crosshair give any gameplay advantage?", a: "It changes nothing about accuracy or recoil. A crosshair is a visual reference; the only real criteria are that you can see it on every map and that it does not hide the target." },
  ],
  sources: [
    { label: "CS2 release notes, 22 September 2026: crosshair system rebuilt", url: "https://store.steampowered.com/news/app/730/view/674006995886407685" },
    { label: "CS2 release notes, 23 September 2026: pixel units, half outline, static square", url: "https://store.steampowered.com/news/app/730/view/674006995886408819" },
    { label: "CS2 release notes, 30 September 2026: outline colour, Static Quadrant, new share code format", url: "https://store.steampowered.com/news/app/730/view/675133527946166402" },
    { label: "CS2 crosshair settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_crosshair.xml" },
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
  ],
  relatedTools: ["cs2-crosshair-generator", "cs2-crosshair-code-decoder", "cs2-autoexec-generator", "cs2-console-commands"],
  relatedGuides: ["how-to-create-a-cs2-autoexec", "cs2-stretched-resolution-guide", "how-to-choose-your-cs2-sensitivity"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
