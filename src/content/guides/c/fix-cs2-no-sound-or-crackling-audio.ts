import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "fix-cs2-no-sound-or-crackling-audio",
  title: "Fix CS2 No Sound, Crackling or Cutting-Out Audio",
  description: "Step-by-step fixes for CS2 with no sound, crackling or audio that cuts out: the game's Audio Device setting, Windows output, sound drivers and other apps.",
  category: "troubleshooting",
  summary: "No sound in CS2 is nearly always the game or Windows sending audio to a device you are not listening on. Crackling and drop-outs are more often caused by drivers, USB power, Bluetooth or another program fighting for the device. Work from the game's Audio Device setting outwards.",
  body: `## Which problem do you have?

- **Silence in CS2, but other programs make sound.** The game is sending audio to the wrong device or a game volume is at zero. Start at step 1.
- **Silence everywhere on the PC.** The problem is Windows or the hardware, not CS2. Start at step 3.
- **Crackling, popping or sound cutting out.** Start at step 4.
- **Game sounds fine but you cannot hear teammates.** That is a voice setting: see [fixing voice chat](/guides/fix-cs2-cant-hear-teammates).

## Step 1: check the game's own settings

Open **Settings > Audio**.

1. **Master Volume** controls every game sound. Make sure it is not at zero.
2. **Audio Device** chooses the output. If you use more than one device, such as a headset and monitor speakers, pick the one you are listening on. Leaving it on the default follows whatever Windows uses.
3. **Play Audio When Game In Background** set to **No** mutes the game when it loses focus. That is expected behaviour, not a fault.

The Music section has its own volumes, so music can be silent while effects play, and the other way round. Our [audio settings guide](/guides/cs2-audio-settings-guide) explains each option.

## Step 2: restart the game after changing devices

If you plugged in a headset after starting CS2, the game may keep using the device it found at launch. Change the Audio Device setting, then restart the game. That alone fixes many "no sound after plugging in" cases.

## Step 3: check Windows

1. Click the speaker icon in the taskbar and confirm the right output device is selected.
2. Open the volume mixer while CS2 is running and make sure the game is not muted or turned down.
3. If the headset has its own software, check it is not muting a game channel.
4. Disconnect output devices you do not use, such as a monitor's built-in speakers over HDMI or DisplayPort, then test again. Fewer devices means fewer chances for the wrong one to become the default.

If nothing on the PC makes sound, the issue is outside CS2. Update the audio driver from your motherboard, laptop or headset maker, as Steam's support page on updating drivers recommends.

## Step 4: crackling and drop-outs

Crackling usually means the audio buffer is running dry. Common causes:

- **Bluetooth headsets.** Bluetooth audio adds latency and can drop out, especially when the microphone is in use at the same time. Test with a wired device.
- **USB headsets on a hub or a front-panel port.** Plug directly into a port on the back of the PC.
- **Sample-rate mismatches.** In Windows' sound control panel, open the device's properties and try a common format such as 48,000 Hz. Test one change at a time.
- **Other programs.** Voice apps, audio enhancers and virtual audio devices can take control of the device. Close them and test. Steam's support page on programs that may interfere with Steam is a useful checklist.
- **CPU spikes.** If the crackle happens at the same moments as stutters, the PC is struggling to keep up with everything. See our guide to [fixing stuttering and FPS drops](/guides/fix-cs2-stuttering-and-fps-drops).

## Step 5: verify the game files

If sound broke right after an update, a damaged file is possible. In Steam, right-click Counter-Strike 2, open **Properties > Installed Files** and choose **Verify integrity of game files**. Our [verification guide](/guides/how-to-verify-cs2-game-files-and-clean-reinstall) explains what that does.

## Step 6: reset audio settings

If you have edited audio commands in an autoexec, comment those lines out and restart. Old commands copied from CS:GO configs can do nothing or produce odd results. Compare your files with a clean config using the [config diff tool](/cs2-config-diff).

## What not to do

- Do not install "audio booster" software to fix crackling. It often makes it worse.
- Do not copy \`snd_\` console values from old guides without knowing what they do. Many CS:GO audio commands no longer exist.
`,
  faq: [
    { q: "Why does CS2 have no sound when other games work?", a: "The game is usually set to a different Audio Device or Master Volume is at zero. Check Settings > Audio, then restart the game after changing the device." },
    { q: "Why does my CS2 audio crackle?", a: "Crackling is commonly caused by Bluetooth or USB hub connections, other audio software taking control of the device, or CPU spikes. Test with a wired device directly on the PC first." },
    { q: "Why is there no sound when CS2 is in the background?", a: "Play Audio When Game In Background is set to No. Change it to Yes under Settings > Audio." },
  ],
  sources: [S.settingsAudio, S.drivers, S.interfere, S.verify],
  relatedTools: ["cs2-audio-settings", "cs2-config-diff", "cs2-autoexec-generator"],
  relatedGuides: ["cs2-audio-settings-guide", "fix-cs2-cant-hear-teammates", "fix-cs2-crashing-on-startup"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
