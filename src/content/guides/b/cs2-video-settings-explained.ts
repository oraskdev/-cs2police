import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-video-settings-explained",
  title: "CS2 Video Settings Explained: Every Advanced Option",
  description: "Every CS2 video setting explained in plain language: what each Advanced Video option does, the values it offers and what changing it costs.",
  category: "settings",
  summary: "CS2 splits its display options between the Video tab (display mode, aspect ratio, resolution, refresh rate, brightness) and Advanced Video (frame pacing plus a dozen quality options). This page walks through every one as it exists in the December 2026 build, with the values the menu offers and what Valve's own tooltip says it does.",
  body: `## How this list was checked

Setting names drift between patches, and many guides still describe CS:GO's menu. The names and values on this page were read from the settings menu files of the live build dated 30 November 2026, and the descriptions paraphrase the tooltips Valve ships with the game. If a later update adds or renames an option, the in-game tooltip is the authority.

## The Video tab

| Setting | Values | What it does |
|---|---|---|
| Display | Your connected monitors | Chooses which monitor the game uses |
| Display Mode | Windowed, Fullscreen, Fullscreen Windowed | Fullscreen takes over the display and lets the game pick the resolution and refresh rate; the two windowed modes follow your desktop |
| Aspect Ratio | Normal 4:3, Widescreen 16:9, Widescreen 16:10 | Filters the resolution list and sets the shape of the rendered image |
| Resolution | Depends on monitor and aspect ratio | Number of pixels rendered |
| Refresh Rate | Depends on monitor | How often the display updates. In the windowed modes this row shows the desktop's current rate |
| Brightness | Slider | Gamma correction. It maps to \`r_fullscreen_gamma\`, and the variable's own description says it only applies in fullscreen modes |

A 4:3 resolution on a widescreen monitor is either stretched or shown with black bars. That choice is made by your graphics driver, not by the game; see the [stretched resolution guide](/guides/cs2-stretched-resolution-guide) and the [stretched resolution calculator](/cs2-stretched-resolution-calculator).

Valve's video recommendations page makes one point about this tab: use the highest refresh rate your monitor supports, and check that Windows is really set to it, because a 60 Hz desktop setting silently limits windowed modes. CS2 also shows a recommendation popup at startup if it detects this.

## Advanced Video: top of the page

**Boost Player Contrast** (Disabled / Enabled). Improves the legibility of players in low contrast situations. The tooltip notes it can cost performance.

### Frame Pacing

This group was added in June 2024.

- **V-Sync** (Disabled / Enabled). Synchronises frames with the display's refresh to remove tearing. On its own it adds input latency, which is why it is usually left off unless paired with the two options below.
- **NVIDIA G-Sync**. An information row, not a switch: it tells you whether G-Sync is active with your current display settings. G-Sync itself is enabled in the NVIDIA Control Panel. It is only relevant with an NVIDIA card and a compatible display.
- **NVIDIA Reflex Low Latency** (Disabled / Enabled / Enabled + Boost). Reduces system latency. Valve's tooltip says Boost may draw more power and slightly affect FPS to reduce latency as far as possible. On supported Radeon hardware the game has a matching **AMD Anti-Lag 2.0** option; both are explained in the [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2).
- **Maximum FPS In Game** and **Maximum FPS In Menus**. Sliders for the \`fps_max\` and \`fps_max_ui\` variables.

## Advanced Video: quality options

**Current Video Values Preset** (Low / Medium / High / Very High / Custom). Sets every option below at once. It switches to Custom as soon as you change one by hand.

| Setting | Values | What it controls |
|---|---|---|
| Multisampling Anti-Aliasing Mode | None, CMAA2, 2x MSAA, 4x MSAA, 8x MSAA | Smooths jagged edges on geometry. CMAA2 is a post-process filter; the MSAA modes sample each edge several times and cost more |
| Global Shadow Quality | Low, Medium, High, Very High | Fidelity of dynamic shadows. The tooltip says higher values can cost both CPU and graphics performance |
| Dynamic Shadows | Sun Only, All | Which light sources make players and smoke cast shadows. Valve warns Sun Only may be a competitive disadvantage, particularly indoors |
| Model / Texture Detail | Low, Medium, High | Texture resolution and geometric complexity of models. Mainly a graphics memory setting |
| Texture Filtering Mode | Bilinear, Trilinear, Anisotropic 2X, 4X, 8X, 16X | Sharpness of textures seen at a shallow angle, such as floors ahead of you |
| Shader Detail | Low, High | Sophistication of lighting and shading on surfaces |
| Particle Detail | Low, Medium, High, Very High | Complexity of particle effects and whether particles cast shadows |
| Ambient Occlusion | Disabled, Medium, High | Soft shading where surfaces meet |
| Parallax Occlusion Mapping | Disabled, Enabled | Gives some surfaces, such as snow, apparent depth |
| High Dynamic Range | Performance, Quality | Precision of the brightness range. Performance lowers quality and can reduce graphics memory use |
| FidelityFX Super Resolution | Disabled (Highest Quality), Ultra Quality, Quality, Balanced, Performance | Renders at a lower resolution and upscales with a spatial filter. Each step down renders fewer pixels |

A few clarifications that old guides get wrong:

- **High Dynamic Range is not HDR monitor output.** It is the internal rendering precision. It does not require, or switch on, an HDR display mode.
- **FidelityFX Super Resolution is an upscaler, not anti-aliasing.** With it enabled the game draws fewer pixels than your chosen resolution and scales the result up, so fine detail at distance gets softer.
- **Smoke grenades are not controlled by Particle Detail in a way that lets you see through them.** Valve describes smoke as a volumetric object that reacts to the map, bullets and explosions, and no video option makes it thinner.

## Settings that no longer exist

If a guide tells you to change one of these, it was written for another game or an older build:

- FXAA Anti-Aliasing, Multicore Rendering, Effect Detail and Shadow Detail (CS:GO-era options whose labels are still in the game files but not in the menu)
- Main Menu Background Scenery and Item Inspect Background Scenery on the Video page (moved in June 2024)
- Laptop Power Savings (removed in June 2024)

## Which ones matter for performance?

That depends on your hardware, so we keep it separate: [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps) explains which part of the PC each option loads and how to test it. If you would rather answer a few questions about your system and get a suggested profile, use the [hardware settings advisor](/cs2-hardware-settings-advisor).
`,
  faq: [
    { q: "Where are the advanced video settings in CS2?", a: "Open Settings, choose Video, then the Advanced Video tab. The Video section also has a third tab, HUD Edge Positions, for moving the HUD in from the screen edges." },
    { q: "What happened to Main Menu Background Scenery and Laptop Power Savings?", a: "Valve removed both from the Video page on 25 June 2024. The scenery choices moved to the main menu and item inspect screens, and Laptop Power Savings was removed because it had never been configurable in CS2." },
    { q: "Is there an FXAA or Multicore Rendering option in CS2?", a: "No. Those were CS:GO settings. The current menu has a single Multisampling Anti-Aliasing Mode option, and Source 2 has no multicore toggle." },
    { q: "What does the asterisk next to some values mean?", a: "The menu marks the value it recommends for your system configuration with an asterisk. It is a suggestion from the game's hardware detection, not a requirement." },
  ],
  sources: [
    { label: "CS2 video settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_video.xml" },
    { label: "CS2 English strings incl. setting names and tooltips (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "CS2 release notes, 25 June 2024: video settings changes", url: "https://store.steampowered.com/news/app/730/view/4257672198473442891" },
    { label: "Steam Support: CS2 Video Settings Recommendations", url: "https://help.steampowered.com/en/faqs/view/418E-7A04-B0DA-9032" },
  ],
  relatedTools: ["cs2-hardware-settings-advisor", "cs2-fps-optimizer", "cs2-resolution-calculator", "cs2-stretched-resolution-calculator"],
  relatedGuides: ["best-cs2-settings-for-fps", "cs2-stretched-resolution-guide", "nvidia-reflex-and-amd-anti-lag-in-cs2"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
