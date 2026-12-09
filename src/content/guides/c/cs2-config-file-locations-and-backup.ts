import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-config-file-locations-and-backup",
  title: "CS2 Config File Locations and How to Back Them Up",
  description: "Where CS2 stores your settings, binds, video options and autoexec, how to find the right Steam userdata folder and how to back up or move your config safely.",
  category: "settings",
  summary: "CS2 keeps two kinds of config. Settings you change in the menus are saved per Steam account under Steam\\userdata\\YOUR-ACCOUNT-ID\\730, in .vcfg files and cs2_video.txt. Files you write yourself, such as autoexec.cfg, go in the game's own game\\csgo\\cfg folder. Back up both before reinstalling or moving to a new PC.",
  body: `## The two places that matter

| What | Where | Who writes it |
|---|---|---|
| Menu settings, crosshair, sensitivity, binds | \`Steam\\userdata\\YOUR-ACCOUNT-ID\\730\\\` (inside \`local\\cfg\` and/or \`remote\\cfg\`) | The game, whenever you change a setting |
| Video settings | \`cs2_video.txt\` in the same userdata folder | The game |
| Your own scripts (autoexec, practice configs) | \`...\\Counter-Strike Global Offensive\\game\\csgo\\cfg\` | You |

The game folder is still called **Counter-Strike Global Offensive** on disk, because CS2 replaced CS:GO in the same Steam app (ID 730). That is also why the userdata folder is named \`730\`.

## Find your account ID folder

The \`userdata\` folder contains one subfolder per Steam account that has signed in on this PC. The folder name is your **account ID**, the short number form of your Steam ID (also called SteamID3 without the brackets), not the long SteamID64.

1. In Steam, open your profile and use our [Steam ID finder](/steamid-finder) to see your Steam ID in every format, or read your friend code under **Friends > Add a Friend**: the friend code is the same number as the account ID.
2. Open \`C:\\Program Files (x86)\\Steam\\userdata\\\` (or the Steam folder you installed to) and open the folder with that number.
3. Open \`730\`. Your CS2 settings are in the \`cfg\` folder under \`local\`, \`remote\` or both.

If you are not sure which folder is current, sort the files by **Date modified** after changing any setting in the game. The file that just changed is the live one.

Community guides disagree about whether the .vcfg files sit in \`local\\cfg\` or \`remote\\cfg\` on current builds, and Valve has not documented it. The safe approach is to back up the whole \`730\` folder rather than guessing.

## What the files are

- \`cs2_user_convars_0_slot0.vcfg\`: settings that belong to you as a player, such as sensitivity, crosshair and HUD options.
- \`cs2_user_keys_0_slot0.vcfg\`: your key binds.
- \`cs2_machine_convars.vcfg\`: settings tied to this PC rather than to you.
- \`cs2_video.txt\`: resolution, display mode and the Advanced Video options.

The names are what most players see; the exact set can change with updates. They are text files in Valve's own format. You can read them, but editing them by hand while the game is running is pointless, because the game rewrites them on exit.

## Back up your config

1. Close CS2 completely.
2. Copy the whole \`Steam\\userdata\\YOUR-ACCOUNT-ID\\730\` folder somewhere safe, such as a USB stick or cloud drive.
3. Copy any files you created in \`game\\csgo\\cfg\`, such as \`autoexec.cfg\` or \`practice.cfg\`. Leave the game's own files there alone: they are restored by verifying the game.
4. Write down your crosshair share code from **Settings > Crosshair**. It is the fastest way to restore your crosshair anywhere, and our [crosshair code decoder](/cs2-crosshair-code-decoder) shows exactly what it contains.

## Restore or move to a new PC

1. Install CS2 and start it once, so the folders exist, then close it.
2. Copy your saved \`730\` folder back into \`Steam\\userdata\\YOUR-ACCOUNT-ID\\\`, replacing the files.
3. Copy your own .cfg files into \`game\\csgo\\cfg\`.
4. Start the game and check sensitivity, binds and video settings.

Video settings are the most likely thing to need a second look on a new PC, because a resolution or refresh rate from the old monitor may not exist on the new one. If the game starts on a black screen after restoring, delete \`cs2_video.txt\` and the game will create a new one with default video settings.

## Steam Cloud

Steam Cloud can synchronise the files in the userdata folder between PCs for games that use it. Two things to know:

- It only syncs what the game registers with Steam Cloud. Your \`autoexec.cfg\` in the game folder is not part of it, so always keep your own copy.
- If Steam reports a cloud conflict when you start the game, choose the side with the newer settings you want to keep. When in doubt, back up both folders first.

## Keep a portable copy instead

The most robust backup is a short \`autoexec.cfg\` with the settings you care about: sensitivity, crosshair and a few binds. It works on any PC once it is in the cfg folder and launched with \`+exec autoexec\`. Our [autoexec guide](/guides/how-to-create-a-cs2-autoexec) covers the setup, and the [autoexec generator](/cs2-autoexec-generator) builds one with commands that still exist in the current build.
`,
  faq: [
    { q: "Where is the CS2 config file?", a: "Menu settings are stored per account in Steam\\userdata\\YOUR-ACCOUNT-ID\\730, in .vcfg files and cs2_video.txt. Your own scripts such as autoexec.cfg go in the game folder under game\\csgo\\cfg." },
    { q: "Why is the CS2 folder called Counter-Strike Global Offensive?", a: "CS2 replaced CS:GO as an update to the same Steam app, ID 730, so Steam kept the original install folder name." },
    { q: "Is my autoexec saved to Steam Cloud?", a: "No. Files you create in the game's cfg folder are not part of the account settings. Keep your own copy of autoexec.cfg." },
    { q: "Can I copy my config to a friend's PC?", a: "Yes. Copy the files into their userdata folder under your own account ID, or simply bring an autoexec.cfg and your crosshair share code. Never share your Steam login to do it." },
  ],
  sources: [S.convars, S.steamCloud, S.verify, S.english],
  relatedTools: ["cs2-autoexec-generator", "cs2-crosshair-code-decoder", "cs2-config-diff", "steamid-finder"],
  relatedGuides: ["how-to-create-a-cs2-autoexec", "fix-cs2-settings-not-saving", "how-to-verify-cs2-game-files-and-clean-reinstall"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
