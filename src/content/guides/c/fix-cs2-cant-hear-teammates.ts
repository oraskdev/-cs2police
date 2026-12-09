import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-cant-hear-teammates",
  title: "Can't Hear Teammates in CS2? How to Fix Voice Chat",
  description: "If you cannot hear teammates in CS2, check Other Player Voice Volume, Mute All But Friends, the scoreboard mute list, your audio device and Windows output.",
  category: "troubleshooting",
  summary: "When you cannot hear anyone on voice, the cause is usually a setting rather than a fault: Other Player Voice Volume at zero, Mute All But Friends set to Always, a player muted on the scoreboard, or game audio going to the wrong device. Check those four in order before touching drivers.",
  body: `## Is it everyone or one person?

Start by working out the scope, because the fix is different:

- **You hear nobody, in every match.** A setting on your side is muting voice, or voice is going to a device you are not listening to.
- **You hear some players but not one.** That player is muted on your scoreboard, has their own microphone problem, or has voice disabled.
- **You hear game sounds but no voice at all.** Voice volume or a mute setting is the likely cause.
- **You hear nothing at all, game sounds included.** That is an audio output problem: see our guide to [fixing no sound or crackling audio](/guides/fix-cs2-no-sound-or-crackling-audio).

If the problem is the other way round, and teammates cannot hear you, our [microphone guide](/guides/fix-cs2-mic-not-working) covers that side.

## Step 1: Other Player Voice Volume

Open **Settings > Audio**. In the Voice section, **Other Player Voice Volume** sets how loud everyone else's voice is. It is stored as \`snd_voipvolume\`, defaults to 1 and runs from 0 to 2. If it has been dragged to zero, voice is silent while every other sound still plays. Set it back to the middle of the slider and test in a match.

## Step 2: Mute All But Friends and Mute Enemy Team

Open **Settings > Game** and find the **Communication** section.

- **Mute All But Friends** (\`cl_mute_all_but_friends_and_party\`) has three values: **No**, **Only in non-competitive modes** and **Always**. On **Always**, you only hear Steam friends and your party, so solo queue sounds silent. Set it to **No** or to the non-competitive option.
- **Mute Enemy Team** (\`cl_mute_enemy_team\`) only affects the other team. It does not explain silence from your own team.

Both settings are easy to change by accident and are remembered between sessions.

## Step 3: check the scoreboard

Hold the scoreboard key during a match and open the player's card. A muted player shows a mute icon, and you can unmute them there. Muting is remembered, so a player you muted weeks ago stays muted when you meet them again.

## Step 4: the audio device

In **Settings > Audio**, **Audio Device** chooses where the game sends sound. If you switch between a headset and speakers, the game may still be sending sound to the old device. Pick the device you are listening on, or leave it on the default and make sure Windows' default output is correct.

Then check Windows. In the sound settings, open the volume mixer while CS2 is running and confirm the game is not muted or turned down. Some headsets have separate game and chat channels; if your headset software sends the game to one channel and you have turned that channel down, voice drops with it.

## Step 5: Play Audio When Game In Background

If voice disappears whenever you alt-tab, **Play Audio When Game In Background** is set to **No**. That is the \`snd_mute_losefocus\` setting. It is working as designed; set it to **Yes** if you want to hear the game while it is not in focus.

## Step 6: is it them?

If only one teammate is silent, ask in text chat whether their microphone works. Their **Voice/Microphone Mode** may be **Disabled**, they may be using push-to-talk without pressing the key, or their microphone may be broken. A player under a communication restriction cannot use voice either. None of those is something you can fix from your side.

## Step 7: when all settings look right

- Restart CS2 after changing the audio device. Some device changes only take effect on restart.
- Close voice apps that take exclusive control of the headset, then test again.
- Verify the game files from Steam if voice broke right after an update. See our guide to [verifying game files](/guides/how-to-verify-cs2-game-files-and-clean-reinstall).

## What not to do

- Do not reinstall audio drivers before you have checked the mute settings. In most cases a setting is the cause.
- Do not raise Other Player Voice Volume to the maximum to make up for a muted channel elsewhere. Fix the mute instead.
`,
  faq: [
    { q: "Why can I hear game sounds but not voice chat in CS2?", a: "Usually Other Player Voice Volume is at zero, or Mute All But Friends is set to Always under Settings > Game > Communication." },
    { q: "How do I unmute a player in CS2?", a: "Open the scoreboard during the match, select the player and unmute them on their card. Mutes are remembered between matches." },
    { q: "Why do I lose all sound when I alt-tab?", a: "Play Audio When Game In Background is set to No. Change it to Yes under Settings > Audio." },
    { q: "Can I mute only the enemy team?", a: "Yes. Mute Enemy Team under Settings > Game > Communication silences the other team without affecting your own." },
  ],
  sources: [S.settingsAudio, S.settingsGame, S.convars, S.mic],
  relatedTools: ["cs2-audio-settings", "cs2-console-commands", "cs2-autoexec-generator"],
  relatedGuides: ["fix-cs2-mic-not-working", "cs2-audio-settings-guide", "fix-cs2-no-sound-or-crackling-audio"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
