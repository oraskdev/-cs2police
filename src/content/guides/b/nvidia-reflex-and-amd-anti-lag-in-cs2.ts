import type { Guide } from "../types";

export const guide: Guide = {
  slug: "nvidia-reflex-and-amd-anti-lag-in-cs2",
  title: "CS2 Reflex 2, NVIDIA Low Latency and AMD Anti-Lag 2",
  description: "Looking for Reflex 2 in CS2? Find the NVIDIA Reflex Low Latency and AMD Anti-Lag 2 settings and decide when to use Enabled or Enabled + Boost.",
  category: "optimization",
  summary: "If you’re looking for NVIDIA Reflex 2 in CS2, check the exact label under Settings > Video > Advanced Video. The NVIDIA Reflex Low Latency control manages the render queue. Selecting Enabled + Boost alone does not confirm that Reflex 2 Frame Warp is active. On supported AMD cards, look for AMD Anti-Lag 2.",
  body: `## Does Enabled + Boost turn on Reflex 2 in CS2?

No. **Enabled + Boost** is a setting for Reflex Low Latency. Boost changes how the GPU manages its clock speed. NVIDIA calls the additional feature in Reflex 2 **Frame Warp**. It uses a newer sample of mouse movement to adjust the rendered view just before display.

To check your setup, open **Settings > Video > Advanced Video** and read the full option name. If the only choices under NVIDIA Reflex Low Latency are Disabled, Enabled and Enabled + Boost, those choices tell you about render pacing and clocks. Check the release notes for your game build for explicit Frame Warp support before assuming it is active. An FPS counter cannot distinguish the two.

For example, two setups can both run at 250 FPS, one frame every 4 ms, while using mouse input sampled at different moments. A demo records the match and cannot reproduce the timing of a physical mouse movement on your display.

## What these settings are for

Between a mouse click and the picture changing on your monitor, several things happen in sequence: the game reads the input, the CPU simulates and prepares a frame, the graphics card renders it, and the display shows it. The total is usually called system latency.

When the graphics card is the slower part, the CPU can prepare frames faster than they are drawn, and finished work waits in a queue. Every queued frame is input that was read earlier than it needed to be. Low latency modes exist to remove that wait. Steam Support's description of Reflex is that it inserts a short sleep before input is processed, so that input is sampled as late as possible before the frame is rendered.

Both vendors' current solutions are built into the game:

| Feature | Hardware | Where to enable it |
|---|---|---|
| NVIDIA Reflex Low Latency | NVIDIA GeForce cards | Settings > Video > Advanced Video > NVIDIA Reflex Low Latency |
| AMD Anti-Lag 2 | Supported AMD Radeon cards; AMD lists the RX 5000 series (RDNA) and newer | The same Frame Pacing group, shown as AMD Anti-Lag 2.0 |

You only see the option that applies to your card.

## NVIDIA Reflex: the three values

- **Disabled.** No latency management.
- **Enabled.** The game paces the CPU so that frames do not queue behind the graphics card.
- **Enabled + Boost.** As above, and according to Valve's in-game tooltip it may draw more power and slightly affect FPS in order to reduce latency as much as possible. NVIDIA describes it as keeping the graphics card at a higher clock state, which helps mostly when the CPU is the limit.

NVIDIA publishes latency reduction percentages for CS2. They are the vendor's own measurements on its test systems, so we do not repeat them as a promise. What can be said without numbers is that the benefit is largest when the graphics card is working at full load, and small when the CPU is the limit and the graphics card is idle part of the time.

Our suggestion: use **Enabled**, and try **Enabled + Boost** if you have a strong graphics card paired with a slower CPU and are not concerned about power draw or heat.

## AMD Anti-Lag 2

Valve's release notes for 22 May 2024 contain a single line: support for AMD Anti-Lag 2 was added. AMD describes Anti-Lag 2 as an in-game technology that requires developer integration, and lists Counter-Strike 2 among the supported titles.

To use it, update to a current AMD Software release, open the Advanced Video page and enable **AMD Anti-Lag 2.0** in the Frame Pacing group. You do not need the older driver-level Anti-Lag toggle in AMD Software for CS2, and there is no reason to stack the two.

## The 2023 Anti-Lag+ bans, briefly

This history is why many AMD owners are still wary, so it is worth stating accurately.

1. In October 2023 an AMD driver release added a feature called Anti-Lag+ for CS2. Unlike Reflex, it was applied from the driver, by intercepting functions inside the game's code.
2. VAC treats modification of game code as cheating. On 13 October 2023 the official CS2 account warned AMD users not to enable Anti-Lag or Anti-Lag+ and explained that the feature was implemented by detouring engine functions.
3. AMD withdrew the feature. On 19 October 2023 Valve's release notes recorded a startup check for incompatible AMD graphics drivers and said Valve would begin reversing VAC bans for affected players.
4. Anti-Lag 2, integrated by the game developer in the same manner as Reflex, arrived in CS2 on 22 May 2024.

The lesson is narrower than "AMD latency features are dangerous". Features that the game itself exposes in its settings are supported. Third-party software that injects into the game process is a risk, whatever it is for.

## V-Sync, G-Sync and FreeSync

Steam Support's video recommendations for CS2 are specific:

1. Use the highest refresh rate your monitor supports, and check that Windows is set to it.
2. If your monitor supports G-Sync or FreeSync, enable it in the graphics driver.
3. If you use G-Sync, also enable **V-Sync** and **NVIDIA Reflex** in the game. With all three, the frame rate is limited to slightly below the refresh rate, so frames stay inside the range where variable refresh works and you get no tearing without the usual V-Sync delay.

Since 25 June 2024 the game shows a popup at startup suggesting this combination when it detects a suitable setup, and the **NVIDIA G-Sync** row in the Frame Pacing group reports whether G-Sync is actually active.

The alternative is the traditional competitive setup: V-Sync off, no variable refresh, the highest frame rate you can hold, and Reflex or Anti-Lag 2 enabled. That gives the lowest latency if your PC renders far above the refresh rate, at the cost of visible tearing. Neither approach is wrong. If your frame rate is near your refresh rate, Valve's combination is usually the more pleasant one; if it is several times higher, many players prefer uncapped.

## What about the driver's own low latency mode?

NVIDIA's control panel has a Low Latency Mode, and AMD Software has the original Anti-Lag. Both work from outside the game and are less precise than an integrated mode. When a game offers Reflex or Anti-Lag 2, the in-game option is the one to use.

## How to check that it helps

Latency is hard to measure without special hardware, so be modest about what you can verify at home.

1. Show frame time in the game's telemetry display; see [how to show FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2).
2. Compare the same scene with the option off and on. Frame rate should be similar. If Boost makes frame times less stable on your system, go back to Enabled.
3. Judge feel over several sessions, not one. A [reaction time test](/reaction-time-test) is too noisy to detect a few milliseconds.

For the wider picture of frame caps and video options, continue with [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps).
`,
  faq: [
    { q: "Can AMD Anti-Lag get me VAC banned in CS2?", a: "The bans in October 2023 came from Anti-Lag+, a driver feature that modified game code. AMD withdrew it and Valve said it would reverse the bans. Anti-Lag 2 is integrated into the game by Valve and enabled from the game's own video settings, so using it is supported." },
    { q: "Should I use Reflex Enabled or Enabled + Boost?", a: "Start with Enabled. Valve's tooltip says the Boost option may draw more power and slightly affect FPS to reduce latency as much as possible, so it is worth testing mainly when your CPU is the limiting part." },
    { q: "Does Reflex lower my FPS?", a: "Enabled normally has little effect on frame rate. Combined with G-Sync and V-Sync it limits FPS to slightly below the display's refresh rate, which is intended. We do not quote numbers because they depend on your system." },
    { q: "Do I need Reflex if I already cap my FPS?", a: "A cap and a latency mode do different jobs. A cap keeps frame times steady; Reflex or Anti-Lag 2 stops rendered frames from queueing behind the graphics card. They can be used together." },
  ],
  sources: [
    { label: "NVIDIA explains Reflex 2 and Frame Warp", url: "https://www.nvidia.com/en-us/geforce/news/reflex-2-even-lower-latency-gameplay-with-frame-warp/" },
    { label: "Steam Support: CS2 Video Settings Recommendations (G-Sync, V-Sync and Reflex)", url: "https://help.steampowered.com/en/faqs/view/418E-7A04-B0DA-9032" },
    { label: "CS2 release notes, 22 May 2024: added support for AMD Anti-Lag 2", url: "https://store.steampowered.com/news/app/730/view/4177730135013203179" },
    { label: "CS2 release notes, 19 October 2023: startup check for incompatible AMD drivers, VAC bans to be reversed", url: "https://store.steampowered.com/news/app/730/view/3717217413231124446" },
    { label: "CS2 release notes, 25 June 2024: Frame Pacing settings", url: "https://store.steampowered.com/news/app/730/view/4257672198473442891" },
    { label: "NVIDIA: Counter-Strike 2 released featuring NVIDIA Reflex", url: "https://www.nvidia.com/en-us/geforce/news/counter-strike-2-released-featuring-nvidia-reflex/" },
    { label: "AMD: Radeon Anti-Lag and Anti-Lag 2", url: "https://www.amd.com/en/products/software/adrenalin/radeon-software-anti-lag.html" },
    { label: "GGRecon: Counter-Strike 2 bans for AMD Anti-Lag users set to be reversed (secondary source)", url: "https://www.ggrecon.com/articles/counter-strike-2-bans-for-amd-anti-lag-users-set-to-be-reversed" },
  ],
  relatedTools: ["cs2-frame-time-calculator", "cs2-fps-optimizer", "cs2-hardware-settings-advisor", "reaction-time-test"],
  relatedGuides: ["best-cs2-settings-for-fps", "cs2-video-settings-explained", "how-to-show-fps-and-network-stats-in-cs2"],
  published: "2026-12-06",
  updated: "2026-12-27",
};
