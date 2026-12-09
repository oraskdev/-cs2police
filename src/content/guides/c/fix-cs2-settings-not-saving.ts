import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-settings-not-saving",
  title: "Fix CS2 Settings Not Saving or Resetting Every Launch",
  description: "Why CS2 forgets your sensitivity, binds or video settings, and the fixes in order: autoexec overrides, read-only files, Steam Cloud conflicts and folder permissions.",
  category: "troubleshooting",
  summary: "When CS2 settings reset, something is either overwriting them at launch or stopping the game from writing them. The usual culprits are an autoexec or launch option that sets the old value again, a config file marked read-only, a Steam Cloud conflict, or a game that was closed before it could save. Check them in that order.",
  body: `## First, find out what is resetting

Change one setting you can easily check, such as **Settings > Game > HUD Scale**, close the game normally from the main menu, start it again and look.

- **The setting stays changed** until something else happens: a script or launch option is overriding a few specific settings. Go to step 1.
- **Every setting goes back** to the old values: the game is not writing its files. Go to step 2.
- **Only video settings reset**: go to step 4.

## Step 1: an autoexec or launch option sets the old value

Anything in \`autoexec.cfg\` runs every time you launch, so if it contains \`sensitivity 2\`, changing sensitivity in the menu only lasts until the next start.

1. Right-click Counter-Strike 2 in your Steam library, choose **Properties** and look at **Launch Options** on the General tab. Note any \`+exec\` entries and any \`+\` commands such as \`+fps_max 400\`.
2. Open the file each \`+exec\` points to in \`game\\csgo\\cfg\` and look for the setting that keeps resetting.
3. Either change the value in the file or remove the line and set it in the menu instead.

Launch options that start with \`+\` are console commands too, so \`+fps_max 0\` in launch options undoes any frame cap you set in the menu. Our [launch options guide](/guides/cs2-launch-options-that-still-work) lists which are worth keeping.

## Step 2: the game cannot write its files

CS2 writes your settings to \`Steam\\userdata\\YOUR-ACCOUNT-ID\\730\\\`. Our [config file locations guide](/guides/cs2-config-file-locations-and-backup) explains how to find the right folder.

1. Close CS2 and open that folder.
2. Right-click each \`.vcfg\` file and \`cs2_video.txt\`, choose **Properties** and make sure **Read-only** is not ticked. Some old "config lock" tips tell you to set it; it stops the game saving anything you change.
3. Make sure the files are not inside a folder synchronised by another backup tool that restores older versions, such as a OneDrive-redirected Steam folder.
4. If your security software has a ransomware or controlled-folder feature, check whether it blocked Steam or CS2 from writing to the Steam folder, and allow it if so.

## Step 3: Steam Cloud brings back old settings

If you play on more than one PC, Steam Cloud can download older settings from another machine. When Steam shows a **Cloud Sync Conflict** dialog at launch, choose the copy with the settings you want; if you picked the wrong one before, change the settings again, quit normally and let Steam upload them before starting on the other PC.

You can see whether Steam Cloud is on for the game under **Properties > General > Keep game saves in the Steam Cloud**. Turning it off is a valid way to rule it out for a test.

## Step 4: video settings reset

Video settings live in \`cs2_video.txt\`. They are saved when you press **Apply** in the video menu. If they reset:

- Make sure you clicked **Apply** before leaving the menu.
- Remove display launch options such as \`-w\`, \`-h\`, \`-fullscreen\` or \`-windowed\`, which set the display mode at every start and override the saved values.
- If the saved resolution is one your monitor does not support, the game falls back to a safe mode. Pick a resolution from the list rather than typing one in a launch option.

## Step 5: the game is not closing cleanly

Settings are written while the game runs and when it exits. If CS2 crashes, is ended from Task Manager, or the PC is switched off while it is open, the last changes can be lost. Quit from the main menu with the power icon and give it a few seconds.

You can also save immediately: open the developer console and type \`host_writeconfig\`. It writes your current settings without waiting for the game to close.

## Still resetting?

1. Back up the userdata \`730\` folder.
2. Delete the .vcfg files and \`cs2_video.txt\` from it, start the game and set everything once.
3. If that sticks, the old files were damaged.

As a last step, [verify the game files](/guides/how-to-verify-cs2-game-files-and-clean-reinstall). Verifying restores the game's own files but does not touch your userdata settings or extra files you added to the cfg folder.
`,
  faq: [
    { q: "Why does my CS2 sensitivity keep resetting?", a: "Almost always because an autoexec.cfg or a +sensitivity launch option sets it again at every launch. Remove the line or change its value to the one you want." },
    { q: "Should I make my CS2 config read-only?", a: "No. A read-only config stops the game saving any setting you change in the menus, which is exactly what makes settings appear to reset." },
    { q: "What does host_writeconfig do?", a: "It saves your current settings to disk immediately. It is a valid command in the current CS2 build and useful after changing settings from the console." },
  ],
  sources: [S.commands, S.launchOptions, S.steamCloud, S.verify],
  relatedTools: ["cs2-autoexec-generator", "cs2-launch-options", "cs2-config-diff"],
  relatedGuides: ["cs2-config-file-locations-and-backup", "how-to-create-a-cs2-autoexec", "cs2-launch-options-that-still-work"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
