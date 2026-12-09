import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-play-cs2-on-linux",
  title: "How to Play CS2 on Linux: Native Version and Drivers",
  description: "CS2 runs natively on Linux through Steam. What Valve's store page requires, how to keep Vulkan drivers current, and fixes for the most common Linux launch problems.",
  category: "troubleshooting",
  summary: "Counter-Strike 2 lists SteamOS and Linux as a supported platform, with a native build that uses Vulkan. Valve's minimum is Ubuntu 20.04 with an AMD GCN or newer, or NVIDIA Kepler or newer, card and up-to-date Vulkan drivers. Most problems come from old drivers or from forcing a compatibility tool on a game that does not need one.",
  body: `## Supported, and native

The Counter-Strike 2 store page lists two platforms: Windows and SteamOS + Linux. On Linux, Steam installs a native build of the game, so you do not need Proton or any other compatibility layer. The native build renders with Vulkan.

## Minimum requirements on Linux

According to the store page:

| | Linux minimum |
|---|---|
| Operating system | Ubuntu 20.04 |
| Processor | 4 hardware CPU threads, Intel Core i5 750 or higher |
| Memory | 8 GB RAM |
| Graphics | AMD GCN or newer, or NVIDIA Kepler or newer, with up-to-date Vulkan drivers |
| Storage | 85 GB free |
| Sound | A sound card is highly recommended |

Ubuntu 20.04 is the named minimum. Other distributions work as long as Steam runs and your graphics driver is current, but Valve only names Ubuntu.

## Step 1: install Steam

Install Steam from your distribution's package manager or from Valve's own package. Use one installation method only: having a distribution package and a Flatpak installed at once leads to two separate Steam libraries and confusion about which one the game is in.

## Step 2: keep the graphics driver current

"Up-to-date Vulkan drivers" is the requirement that causes the most trouble.

- **AMD and Intel:** the Mesa drivers include Vulkan support. Newer Mesa releases are generally better for new games; how you get them depends on your distribution.
- **NVIDIA:** use NVIDIA's proprietary driver from your distribution's packages. The open-source nouveau driver is not the route to a playable experience.

Check which Vulkan device the system sees with \`vulkaninfo --summary\` (from the vulkan-tools package). If your graphics card does not appear, the driver is the problem, not the game.

## Step 3: install and launch

Install Counter-Strike 2 from your Steam library as you would on Windows. In **Properties > Compatibility**, leave **Force the use of a specific Steam Play compatibility tool** unticked. Forcing Proton makes Steam download and run the Windows version instead of the native one.

The first launch builds shader caches and can take a while. Stutter in the first matches on a new map is normal while the cache fills.

## Common problems

**The game does not start.** Verify the files (**Properties > Installed Files > Verify integrity of game files**), check that no launch options are set, and confirm the Vulkan driver works. Our [crash guide](/guides/fix-cs2-crashing-on-startup) has a Linux section.

**Low frame rate on a laptop with two GPUs.** The game may be running on the integrated graphics. Use your desktop environment's option for launching a program on the dedicated GPU, or, on NVIDIA laptops, PRIME render offload as described in your distribution's documentation. Confirm which GPU is in use with your driver's tools, such as \`nvidia-smi\` on NVIDIA.

**No sound.** Make sure the correct output is selected in your sound settings and in CS2's **Settings > Audio > Audio Device**. See [fixing no sound](/guides/fix-cs2-no-sound-or-crackling-audio).

## Configs and settings

Your settings are stored in Steam's userdata folder under your Steam install, the same way as on Windows. On Linux the Steam folder is usually in your home directory. The game's own \`cfg\` folder, where an autoexec goes, is inside the game install under \`game/csgo/cfg\`. Our [config file guide](/guides/cs2-config-file-locations-and-backup) explains which files matter.

## Steam Deck

SteamOS is a Linux distribution, so the same native build runs there. Valve's store page does not state a Steam Deck rating for the game, so check the Steam Deck compatibility shown in your own Steam client before buying hardware for it.
`,
  faq: [
    { q: "Does CS2 run natively on Linux?", a: "Yes. The store page lists SteamOS + Linux as a supported platform and Steam installs a native Vulkan build. You do not need Proton." },
    { q: "What are CS2's Linux requirements?", a: "The store page lists Ubuntu 20.04, a 4-thread Intel Core i5 750 or better, 8 GB RAM, 85 GB of space, and an AMD GCN+ or NVIDIA Kepler+ GPU with up-to-date Vulkan drivers." },
    { q: "Should I use Proton for CS2?", a: "No. Forcing a compatibility tool makes Steam run the Windows version. Leave the compatibility option unticked to use the native build." },
  ],
  sources: [S.storePage, S.verify, S.drivers],
  relatedTools: ["cs2-hardware-fps-estimator", "cs2-launch-options", "cs2-fps-optimizer"],
  relatedGuides: ["fix-cs2-crashing-on-startup", "cs2-config-file-locations-and-backup", "fix-cs2-stuttering-and-fps-drops"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
