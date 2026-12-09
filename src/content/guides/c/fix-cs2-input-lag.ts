import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-input-lag",
  title: "How to Reduce Input Lag in CS2, Step by Step",
  description: "A checklist for CS2 input lag: the default 120 FPS cap, V-Sync, Reflex or Anti-Lag 2, refresh rate, monitor processing and mouse polling, in a sensible order.",
  category: "optimization",
  summary: "Input lag is the delay between moving your mouse and seeing it on screen. In CS2 the largest causes are usually a frame cap left at the default of 120, V-Sync without a latency setting, a monitor running at the wrong refresh rate, and TV-style picture processing. Fix those before looking at anything else.",
  body: `## The chain from hand to screen

Every frame passes through the same stages: the mouse reports movement, the game processes it, the graphics card renders the frame, and the monitor shows it. Lag can be added at any stage. This guide goes through them in order of how often they are the problem, and links to the detailed guides for each.

Do not confuse input lag with network delay. Ping and packet loss affect what other players see and how hits register on the server; they do not make your own crosshair feel sluggish. For those, see [fixing packet loss and high ping](/guides/fix-cs2-packet-loss-and-high-ping).

## 1. Check the frame cap

The \`fps_max\` variable defaults to **120** in the current build. If you have never changed it, CS2 stops at 120 frames per second even on a 240 Hz monitor, and every frame waits longer than it needs to.

Set **Maximum FPS In Game** in **Settings > Video > Advanced Video** from the main menu. Since August 2025 the cap cannot be changed while you are connected to a server, so do it before joining a match. A cap a little below what your PC can hold steadily is a good starting point; our [FPS cap calculator](/cs2-fps-cap-calculator) helps you pick one.

## 2. V-Sync and the latency setting

**V-Sync** makes frames wait for the monitor, which removes tearing but can add delay, especially if the frame rate hits the refresh rate. If you use V-Sync, also use **NVIDIA Reflex Low Latency** or **AMD Anti-Lag 2.0** in the Frame Pacing group. Valve added these options together in June 2024. Our [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2) explains the combinations, including G-Sync and FreeSync.

If you do not mind tearing, try V-Sync off with the latency setting enabled and compare frame times and feel against your V-Sync setup.

## 3. Refresh rate

A 144 Hz or 240 Hz monitor only helps if it is actually running at that rate. Check three places:

1. Windows display settings: the refresh rate of the monitor.
2. **Settings > Video > Refresh Rate** in CS2.
3. The cable and port: some older HDMI cables and ports cannot carry high refresh rates at your resolution.

Our [refresh rate test](/cs2-refresh-rate-test) shows what your browser is receiving, and the guide to [setting up your monitor](/guides/cs2-monitor-and-refresh-rate-setup) covers the details.

## 4. The monitor's own settings

Monitors and especially TVs can add processing: motion smoothing, noise reduction, "dynamic contrast" and similar. Turn these off, or use the monitor's game mode. Some monitors have an overdrive setting; the highest level can cause visible artefacts without reducing lag further, so try the middle setting.

## 5. Stable frame times

Average FPS does not tell you how smooth the game is. A single long frame is felt as a hitch. Turn on the game's performance display ([how to show FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2)) and watch the frame time graph. If it spikes, work through [fixing stuttering and FPS drops](/guides/fix-cs2-stuttering-and-fps-drops).

## 6. Display mode

Fullscreen and Fullscreen Windowed can behave differently depending on your GPU, driver and Windows version. Test both with the same settings and compare frame times rather than relying on a general rule. Our [alt-tab and fullscreen guide](/guides/fix-cs2-alt-tab-and-fullscreen-problems) explains the modes.

## 7. The mouse

Most gaming mice report at 1000 Hz, which adds at most one millisecond. Wireless mice with a low battery, a mouse on a USB hub, or a polling rate left at 125 Hz can add more. Check what your mouse reports with the [polling rate test](/mouse-polling-rate-test). If aim feels inconsistent rather than slow, see [mouse feels wrong](/guides/fix-cs2-mouse-feels-wrong).

## How to tell whether it helped

Input lag is hard to judge by feel. Change one thing at a time and compare in the same situation, such as a bot practice map. The [reaction time test](/reaction-time-test) is a rough way to compare setups, although your own reaction time varies more than most settings do.
`,
  faq: [
    { q: "What is the default FPS cap in CS2?", a: "The fps_max variable defaults to 120 in the current build. Set Maximum FPS In Game from the main menu, because it cannot be changed while connected to a server." },
    { q: "Does V-Sync add input lag in CS2?", a: "It can, because frames wait for the monitor. Pair it with NVIDIA Reflex or AMD Anti-Lag 2.0, or turn it off if you accept tearing." },
    { q: "Does high ping cause input lag?", a: "No. Ping affects how the server sees your actions, not how fast your own view responds to the mouse." },
  ],
  sources: [S.convars, S.settingsVideo, S.frameSettings, S.fpsLock, S.reflexNvidia, S.antiLag],
  relatedTools: ["cs2-fps-cap-calculator", "cs2-refresh-rate-test", "mouse-polling-rate-test", "cs2-frame-time-calculator"],
  relatedGuides: ["nvidia-reflex-and-amd-anti-lag-in-cs2", "best-cs2-settings-for-fps", "cs2-monitor-and-refresh-rate-setup"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
