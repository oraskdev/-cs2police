import type { Guide } from "../types";

export const guide: Guide = {
  slug: "best-cs2-settings-for-fps",
  title: "Best CS2 Settings for FPS: What Each Option Really Costs",
  description: "An honest look at CS2 settings for FPS: which video options cost frames, which ones cost visibility, and how to test changes on your own PC.",
  category: "settings",
  summary: "There is no single best preset, because the right settings depend on whether your CPU or your graphics card is the limit. Lower the options that only cost frames, keep the few that affect what you can see, and measure every change with the built-in telemetry instead of trusting a list. We do not publish FPS figures or pro settings, because nobody can promise numbers for your hardware.",
  body: `## Start with the bottleneck, not a preset

Every frame in CS2 needs work from two parts of your PC. The CPU simulates the game and prepares the frame; the graphics card draws it. Whichever one finishes last sets your frame rate. That is why copying a settings list rarely does what the list promises: an option that helps a GPU-limited laptop may do nothing on a desktop whose CPU is the limit.

A quick way to tell which case you are in:

1. Turn on the telemetry display (**Settings > Game > Telemetry > Show frame time and FPS > Always**). Our guide on [showing FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2) covers every option.
2. Load a practice match on a map you play and note the frame rate in a busy spot.
3. Lower the resolution by one step and look again.

If the number rises clearly, the graphics card was the limit and the video options below will matter. If it barely moves, the CPU is the limit, and the list of useful changes is much shorter.

## What each option costs

The names and values below are taken from the live game's settings menu, and the "what Valve says" column paraphrases the tooltip the game itself shows. Everything is on **Settings > Video > Advanced Video** unless noted.

| Setting | Mostly loads | What Valve's tooltip says | Visibility trade-off |
|---|---|---|---|
| Resolution (Video tab) | GPU | n/a | Fewer pixels means softer distant targets |
| FidelityFX Super Resolution | GPU | May improve performance by rendering at reduced resolution and upscaling | Blurrier image the further you go from Disabled |
| Multisampling Anti-Aliasing Mode | GPU | Higher quality can degrade graphics performance | None or CMAA2 leaves more shimmer on thin edges |
| Global Shadow Quality | CPU and GPU | Higher settings can degrade CPU and graphics performance | Lower settings make player shadows coarser |
| Dynamic Shadows | GPU | Sun Only can improve performance but might leave you at a competitive disadvantage, particularly indoors | Sun Only removes shadows cast by other lights |
| Model / Texture Detail | GPU memory | Decreasing may improve performance on low-end systems | Mostly cosmetic |
| Texture Filtering Mode | GPU | Higher quality can degrade graphics performance | Floors and walls look blurrier at an angle on low modes |
| Shader Detail | GPU | Higher settings can degrade graphics performance | Cosmetic |
| Particle Detail | GPU | Controls particle complexity and whether particles cast shadows | Cosmetic for most effects |
| Ambient Occlusion | GPU | Enabling it can degrade graphics performance | Cosmetic contact shading |
| Parallax Occlusion Mapping | GPU | Gives some surfaces, such as snow, real looking depth; can degrade performance | Cosmetic |
| High Dynamic Range | GPU and GPU memory | Performance lowers HDR quality, may raise performance and reduce GPU memory use | Slight banding in bright or dark areas |
| Boost Player Contrast | GPU | Improves the legibility of players in low contrast situations; can degrade performance | Off makes players harder to pick out |

Two rows deserve a second look before you set them to the cheapest value.

**Dynamic Shadows.** This is the only option where Valve's own text warns about a competitive downside. A shadow that appears around a corner before the player does is information, and Sun Only removes the shadows cast by indoor lights.

**Boost Player Contrast.** It exists purely to make player models easier to read. Treat its cost as the price of visibility, and only turn it off if you have measured that you need the frames.

Everything else in the table is a quality-for-frames trade with no effect on what you can know about the round.

## Frame pacing: caps, V-Sync and latency settings

The **Frame Pacing** group at the top of Advanced Video does not make the game render faster, but it decides how the frames you have are delivered.

- **Maximum FPS In Game** and **Maximum FPS In Menus** are sliders for the \`fps_max\` and \`fps_max_ui\` variables. A cap slightly below what your PC can hold gives steadier frame times than an uncapped rate that swings. Since August 2025 the in-game cap cannot be changed while you are connected to a server, so set it in the main menu.
- **V-Sync**, **NVIDIA G-Sync** and **NVIDIA Reflex Low Latency** (or AMD Anti-Lag 2 on supported Radeon cards) are covered in our [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2). The short version of Valve's advice: if you use G-Sync, enable V-Sync and Reflex with it, and accept that this limits you to just under the display's refresh rate.

Average FPS is only half of the picture. A round feels bad when single frames arrive late, which is why the telemetry display shows the slowest recent frame time next to the average. The [frame time calculator](/cs2-frame-time-calculator) converts between the two if you prefer to think in milliseconds.

## A method that works on any PC

1. Pick the preset under **Current Video Values Preset** that is closest to what you want. The menu marks the values it recommends for your system with an asterisk.
2. Set Dynamic Shadows and Boost Player Contrast on purpose, as described above.
3. Choose a resolution and aspect ratio and stick with them for the test. The [resolution calculator](/cs2-resolution-calculator) shows the pixel count of each option.
4. Change one setting, replay the same spot in a practice match, and write down the average FPS and the worst frame time.
5. Keep the change only if you can see the difference in the numbers or on screen.
6. Set a frame cap you can hold in a smoke-heavy fight, not in an empty corridor.

If you want a starting point for step 1, the [FPS optimizer](/cs2-fps-optimizer) and [hardware settings advisor](/cs2-hardware-settings-advisor) turn the table above into a suggested profile and explain each choice.

## Outside the video menu

- **CPU Cores Usage Preference** (Settings > Game) decides whether work prefers performance cores on CPUs that mix core types. Valve's tooltip says the best value varies by hardware and that a restart is needed, so test it rather than assume.
- **Background software and drivers.** Steam Support's performance article lists closing background applications and updating drivers as the first things to try.
- **Launch options.** None has a documented FPS benefit in CS2; see [launch options that still work](/guides/cs2-launch-options-that-still-work).
`,
  faq: [
    { q: "What is the single most effective CS2 setting for FPS?", a: "It depends on the bottleneck. If the graphics card is the limit, resolution, FidelityFX Super Resolution and anti-aliasing are the usual big levers. If the CPU is the limit, video settings move the number far less, and Valve's own tooltip names Global Shadow Quality as one of the options that costs CPU as well as GPU time." },
    { q: "Should I set every CS2 video option to low?", a: "Not blindly. Valve's in-game description of Dynamic Shadows says the Sun Only option can improve performance but may leave you at a competitive disadvantage, particularly indoors. Boost Player Contrast also exists to make players easier to read. Decide those two on visibility, not on frames." },
    { q: "Why can't I change fps_max during a match?", a: "Since the 14 August 2025 update, fps_max can no longer be changed while connected to a server. Set it from the main menu with the Maximum FPS In Game slider or the console before you queue." },
    { q: "Do launch options add FPS in CS2?", a: "No launch option has a documented, repeatable FPS gain in CS2. Video settings, drivers and background software matter far more. See our guide to launch options that still work for the details." },
  ],
  sources: [
    { label: "CS2 video settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_video.xml" },
    { label: "CS2 English strings incl. Valve's setting tooltips (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "CS2 release notes, 25 June 2024: Frame Pacing section and FPS sliders", url: "https://store.steampowered.com/news/app/730/view/4257672198473442891" },
    { label: "CS2 release notes, 14 August 2025: fps_max locked while connected", url: "https://store.steampowered.com/news/app/730/view/657081807721726196" },
    { label: "Steam Support: Source2 Telemetry HUD", url: "https://help.steampowered.com/en/faqs/view/5E6F-5B36-5485-F6B9" },
    { label: "Steam Support: Troubleshooting Game Performance Issues", url: "https://help.steampowered.com/en/faqs/view/5B03-A517-D747-9421" },
  ],
  relatedTools: ["cs2-fps-optimizer", "cs2-hardware-settings-advisor", "cs2-frame-time-calculator", "cs2-resolution-calculator"],
  relatedGuides: ["cs2-video-settings-explained", "how-to-show-fps-and-network-stats-in-cs2", "cs2-launch-options-that-still-work"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
