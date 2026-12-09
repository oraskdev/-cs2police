import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-low-fps-on-laptop",
  title: "Fix Low CS2 FPS on a Gaming Laptop: GPU, Power and Heat",
  description: "Low CS2 FPS on a laptop usually means the wrong GPU, battery power limits, heat or a display wired through integrated graphics. How to check each one and fix it.",
  category: "optimization",
  summary: "Laptops lose frame rate in ways desktops do not: the game can run on the integrated graphics instead of the dedicated GPU, power limits drop on battery, the CPU and GPU slow down when hot, and some screens are wired through the integrated graphics. Plug in, make sure CS2 uses the high-performance GPU, keep it cool, then tune the in-game settings.",
  body: `## Check this first: is it plugged in?

Most gaming laptops limit power heavily on battery. The same game can lose a large share of its frame rate when unplugged. Plug the charger in and set Windows' power mode to the best performance option before measuring anything. If your laptop maker's control software has performance profiles, pick the high-performance one while gaming.

## Step 1: make sure CS2 uses the dedicated GPU

Laptops with two graphics processors switch between them to save power. If CS2 runs on the integrated one, frame rates are a fraction of what they should be.

Windows lets you choose per app. Microsoft's support page describes it: open **Settings > System > Display > Graphics**, find Counter-Strike 2 in the list (or add \`cs2.exe\` from the game folder under \`game\\bin\\win64\`), open its **Options** and choose **High performance**. The choices are to let Windows decide, power saving, or high performance.

Your GPU driver's control panel may have its own per-app setting too; make sure the two agree. To check which GPU the game is using, open Task Manager while CS2 is running and look at the GPU column on the Processes tab.

## Step 2: the display connection

On many laptops, the built-in screen is connected through the integrated graphics, and frames from the dedicated GPU are passed through it. Some laptops have a MUX switch or "dGPU only" mode in their control software or BIOS that connects the screen directly to the dedicated GPU. If yours has one, try it. If you use an external monitor, find out which port is wired to the dedicated GPU; your laptop's manual usually says.

## Step 3: heat

Laptops reduce clock speeds when they get hot. If the frame rate is fine for the first few minutes and then drops, heat is the likely cause.

- Play on a hard, flat surface. Soft surfaces block the air intakes underneath.
- Clean dust from the vents. Follow your manufacturer's instructions; some models void the warranty if opened.
- A laptop stand that raises the back improves airflow on many models.
- Set a frame cap. A cap a little below what the laptop can hold steadily produces less heat and more even frame times than running uncapped. Use **Maximum FPS In Game** under **Settings > Video > Advanced Video** from the main menu; the [FPS cap calculator](/cs2-fps-cap-calculator) helps pick a value.

## Step 4: drivers

Laptops often need graphics drivers from both the GPU maker and the laptop maker. Steam's support page on updating drivers recommends keeping graphics drivers current. If the laptop maker's driver is very old, check whether the GPU maker's driver supports your model.

## Step 5: in-game settings

Once the hardware side is right, tune the game:

1. Start from the **Low** or **Medium** preset under **Advanced Video**.
2. Lower the resolution if the GPU is the limit. **FidelityFX Super Resolution** renders at a lower resolution and scales up, at some cost in sharpness.
3. Leave shadows and ambient occlusion low; they are among the costlier options.

Our [best settings for FPS](/guides/best-cs2-settings-for-fps) explains what each option costs, and the [hardware settings advisor](/cs2-hardware-settings-advisor) suggests a starting point for your hardware.

## Step 6: background software

Laptops often ship with extra utilities that run all the time. Close what you do not need while playing, especially other overlays and recorders. See our [overlay guide](/guides/fix-cs2-overlay-and-notification-problems).

## Know the limit

A laptop's GPU is often much slower than a desktop GPU with a similar name. Compare against realistic numbers with the [hardware FPS estimator](/cs2-hardware-fps-estimator) rather than desktop benchmarks.
`,
  faq: [
    { q: "Why is CS2 FPS lower on battery?", a: "Most gaming laptops limit CPU and GPU power on battery. Plug in and choose the best performance power mode." },
    { q: "How do I make CS2 use my NVIDIA or AMD GPU on a laptop?", a: "In Windows, open Settings > System > Display > Graphics, select Counter-Strike 2, open Options and choose High performance." },
    { q: "Why does my laptop's FPS drop after a few minutes?", a: "That is usually heat: the laptop lowers its clock speeds when hot. Improve airflow, clean the vents and set a frame cap." },
  ],
  sources: [S.winGraphics, S.drivers, S.performance, S.videoRecs],
  relatedTools: ["cs2-hardware-fps-estimator", "cs2-hardware-settings-advisor", "cs2-fps-cap-calculator", "cs2-fps-optimizer"],
  relatedGuides: ["best-cs2-settings-for-fps", "fix-cs2-stuttering-and-fps-drops", "cs2-video-settings-explained"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
