import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-update-stuck-or-disk-write-error",
  title: "Fix a Stuck CS2 Update or a Steam Disk Write Error",
  description: "CS2 update stuck, very slow or failing with a disk write error? Repair the Steam library folder, clear the download cache, check the drive and antivirus.",
  category: "troubleshooting",
  summary: "Most stuck or failing CS2 updates come from one of four things: Steam cannot write to the library folder, the download cache is damaged, the drive has errors or is full, or security software is blocking file writes. Steam's own tools fix the first two in a minute; check the drive and antivirus next.",
  body: `## First, wait a little

Large CS2 updates download compressed data and then spend a long time on the "verifying" or "allocating" steps, during which the download speed falls to zero. That is normal. If the progress bar has not moved at all for ten minutes and the disk is not busy, continue below.

Also check that Steam itself is up to date. Restart Steam once; it installs client updates at launch.

## Step 1: make sure there is enough free space

An update needs room for the new files as well as the old ones while it is being applied. If the drive is nearly full, the update can stall or fail. Free some space, or move the game to a bigger drive as described in our guide to [moving CS2 to another drive](/guides/how-to-move-cs2-to-another-drive).

## Step 2: repair the library folder

Steam's support page on update and installation issues explains that library folders must be writable by every user on the PC, and that those permissions can break. Steam has a built-in fix:

1. Open **Steam > Settings > Storage**.
2. Select the drive that holds Counter-Strike 2.
3. Open the **...** menu and choose **Repair Folder**.

This resets the permissions Steam needs. Try the update again afterwards.

## Step 3: clear the download cache

A damaged download cache can stop updates from starting or make them fail repeatedly. Steam's support page on clearing the download cache describes it: open **Steam > Settings > Downloads** and choose **Clear Cache**. Steam will ask you to log in again. Your games and settings are not deleted.

## Step 4: change the download region

If the update is just slow rather than stuck, the content server Steam chose may be busy. Under **Steam > Settings > Downloads**, set **Download Region** to a nearby location and restart Steam. Try two or three regions; the closest one is not always the fastest.

## Step 5: check the drive for errors

A "disk write error" can mean the drive itself has a problem. On Windows, right-click the drive in File Explorer, open **Properties > Tools** and run **Error checking**. Steam's support page points to the same tool. If the drive reports errors or is failing, back up your data first.

As a test, Steam suggests installing to a different drive. Create a new library folder on another drive under **Settings > Storage** and see whether the update succeeds there. If it does, the original drive or its folder is the problem.

## Step 6: antivirus and other software

Security software that scans every file as it is written can slow updates to a crawl or block them. Steam's support page on update problems notes that antivirus software hooks deep into the system and can affect disk and network operations. Temporarily disable real-time scanning for a test, or add the Steam library folder as an exclusion in your security software. Re-enable protection afterwards.

## Step 7: verify the files

Once the update finishes, or if it ends in an error about corrupt files, verify the game: right-click Counter-Strike 2 in your library, open **Properties > Installed Files** and choose **Verify integrity of game files**. See our [verification guide](/guides/how-to-verify-cs2-game-files-and-clean-reinstall).

## What not to do

- Do not delete random files from the steamapps folder to free space. Use **Settings > Storage** to uninstall games cleanly.
- Do not turn off your security software permanently. Use an exclusion instead.
- Do not download CS2 files from anywhere other than Steam.
`,
  faq: [
    { q: "What does a Steam disk write error mean for CS2?", a: "Steam could not write the update to disk. The usual causes are folder permissions, a full or failing drive, or security software blocking the write. Repair the library folder under Settings > Storage first." },
    { q: "Does clearing the Steam download cache delete my games?", a: "No. It removes temporary download data and asks you to log in again. Installed games and settings stay." },
    { q: "Why does the CS2 update sit at 0 bytes per second?", a: "After downloading, Steam spends time verifying and applying the files, and the speed shows zero during that step. If nothing changes for ten minutes and the disk is idle, try the steps in this guide." },
  ],
  sources: [S.updateInstall, S.downloadCache, S.verify, S.downloads],
  relatedTools: ["patch-tracker", "status", "cs2-error-code-finder"],
  relatedGuides: ["how-to-verify-cs2-game-files-and-clean-reinstall", "how-to-move-cs2-to-another-drive", "fix-cs2-crashing-on-startup"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
