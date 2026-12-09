import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-move-cs2-to-another-drive",
  title: "How to Move CS2 to Another Drive Without Redownloading",
  description: "Move Counter-Strike 2 to an SSD or another drive with Steam's own Move Install Folder option, keep your settings, and avoid a full redownload.",
  category: "optimization",
  summary: "Steam can move CS2 between drives for you. Create a Steam library folder on the new drive under Settings > Storage, then move the game there from Storage or from the game's Properties > Installed Files. Your settings are stored per account, not with the game, so they are not affected.",
  body: `## Why move CS2?

The most common reasons are running out of space and moving the game to a faster drive. CS2 loads maps, textures and shaders from disk, so an SSD shortens loading times compared with a hard drive. It does not raise your frame rate once a map is loaded, so do not expect a big FPS change from the move alone.

## Before you start

- Make sure the new drive has enough free space for the whole game. Check the current size in **Steam > Settings > Storage**.
- Close CS2. Steam cannot move a game that is running or updating.
- Let any pending update finish first.
- Steam's support page recommends backing up your steamapps folder before moving games. On a healthy drive the move is reliable, but a backup costs nothing if you have the space.

## Step 1: create a library folder on the new drive

1. Open **Steam > Settings > Storage**.
2. Use the drive selector at the top and choose **Add Drive** (the **+** button).
3. Pick the drive you want. Steam creates a SteamLibrary folder on it.

You only need to do this once per drive. Future installs can go there too.

## Step 2: move the game

There are two ways, and they do the same thing.

**From Storage:** in **Steam > Settings > Storage**, select the drive that currently holds CS2, tick Counter-Strike 2 and click **Move**. Choose the new drive.

**From the game:** right-click Counter-Strike 2 in your library, open **Properties > Installed Files** and click **Move Install Folder**. Choose the new library.

Steam copies the files, checks them and removes the old copy. Depending on drive speed, this takes a few minutes to much longer for a hard drive.

## Step 3: check the game

Launch CS2 once. The first start after a move can take longer while shaders are rebuilt. If the game reports missing or damaged files, verify it: **Properties > Installed Files > Verify integrity of game files**. Our [verification guide](/guides/how-to-verify-cs2-game-files-and-clean-reinstall) explains what that checks.

## What happens to your settings?

Your in-game settings, crosshair, binds and video options are stored in Steam's userdata folder for your account, not in the game folder, so they stay where they are. Files you created yourself inside the game folder, such as \`autoexec.cfg\` in \`game\\csgo\\cfg\`, move with the game. If you want to be safe, copy them first; our [config file guide](/guides/cs2-config-file-locations-and-backup) lists what to back up.

Launch options are stored by Steam per game and are not affected.

## Moving the whole Steam installation

Moving Steam itself is a different and more involved process. Steam's support page covers it: you exit Steam and move the Steam folder while keeping the steamapps and userdata folders. In most cases you do not need to do this; moving only CS2 to a new library is simpler and safer.

## If the move fails

- **Disk write error or permission error:** repair the new library folder under **Settings > Storage** (the **...** menu, **Repair Folder**) and try again. Our guide to [fixing update and disk write errors](/guides/fix-cs2-update-stuck-or-disk-write-error) has more detail.
- **Not enough space:** Steam needs the full game size free on the target drive.
- **The move button is greyed out:** close the game and wait for any download to finish.
`,
  faq: [
    { q: "Will moving CS2 delete my settings?", a: "No. Settings are stored in Steam's userdata folder for your account, not in the game folder. Files you put in the game's cfg folder, such as autoexec.cfg, move with the game." },
    { q: "Does moving CS2 to an SSD increase FPS?", a: "It shortens loading times. It does not meaningfully change frame rate once a map has loaded." },
    { q: "Do I need to redownload CS2 to move it?", a: "No. Steam's Move Install Folder option copies the existing files to the new library." },
  ],
  sources: [S.moving, S.updateInstall, S.verify],
  relatedTools: ["cs2-fps-optimizer", "cs2-hardware-settings-advisor", "cs2-launch-options"],
  relatedGuides: ["cs2-config-file-locations-and-backup", "fix-cs2-update-stuck-or-disk-write-error", "how-to-verify-cs2-game-files-and-clean-reinstall"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
