import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-audio-settings-guide",
  title: "CS2 Audio Settings Guide: EQ, Isolation, Voice and Music",
  description: "CS2 audio settings explained: EQ profiles, L/R Isolation, Perspective Correction, voice chat and per-mode music volumes, with a setup for hearing footsteps.",
  category: "settings",
  summary: "CS2 does its own 3D audio processing, so Valve's advice in the settings menu is to use stereo headphones and switch off any external virtual surround or audio enhancement. Inside the game, the options that change what you hear are EQ Profile, L/R Isolation and Perspective Correction; the defaults (Natural, 0%, Yes) are the physically accurate choices. Most of the remaining gain comes from turning music down so it never covers footsteps.",
  body: `## Start outside the game

The Audio page opens with a note from Valve. In short: CS2 is best enjoyed with stereo headphones, the game has its own 3D audio processing based on each sound source and the map geometry, and Valve recommends disabling external audio enhancements and virtual surround sound.

That gives a short checklist before you touch a slider:

1. Use stereo headphones, and set the output device to stereo in your operating system.
2. Turn off "7.1 surround", "spatial sound" and similar features in your headset software and in Windows. They process a signal that the game has already positioned, which smears direction instead of improving it.
3. Turn off loudness equalisation, bass boost and comparable enhancements while you set up. Add them back later only if you can hear that they help.

## The Audio tab

Settings > Audio has four tabs: **Audio**, **Voice**, **Music** and **Game Mode EQ**.

| Setting | Values | What it does |
|---|---|---|
| Master Volume | Slider | Overall game volume (\`volume\`) |
| Main Menu Ambience Volume | Slider | Background sound of the menu scenery |
| Audio Device | Your output devices | Which device the game plays through |
| EQ Profile | Natural, Crisp, Smooth | Tonal balance, see below |
| L/R Isolation | 0% to 100% | Blend between the 3D mix and hard left/right panning |
| Perspective Correction | Yes, No | How sounds near the edge of your view are panned |
| Play Audio When Game In Background | Yes, No | Whether you still hear the game after alt-tabbing |

### EQ Profile

Valve's tooltips describe the three profiles like this:

- **Natural** (default). No additional colouration.
- **Crisp.** Enhances the mid and high frequency bands. It can make detail stand out, and the tooltip itself warns it may sound harsh.
- **Smooth.** Reduces mid to high frequencies, intended to cut harshness, volume spikes and ear fatigue.

None of them reveals information the others hide. Pick Natural, play a few matches, and only switch if gunfire is tiring (try Smooth) or detail feels buried on your headphones (try Crisp).

### L/R Isolation

At 0%, the default, sounds are mixed the physically accurate way: something to your right is still slightly audible in your left ear, as it would be in a room. Raising the slider moves towards hard panning, where a source directly to your side plays almost entirely in one ear. Valve's tooltip says this gives a strong sense of left versus right but can be positionally misleading at certain angles, and describes it as an option for players who prefer the legacy panning behaviour. Unless you are in that group, stay near the default.

### Perspective Correction

With **Yes** (default), sounds are placed to match your field of view as you look at the screen: something at the edge of the picture sounds slightly in front of you, and only sources that are off-screen and directly to your side are fully panned left or right. With **No**, sources at the edge of your view are already panned strongly to one side. Valve's tooltip suggests No for people who sit very close to the screen or use a wearable display. For a normal desk setup, leave it on.

## The Voice tab

| Setting | Notes |
|---|---|
| Other Player Voice Volume | Volume of teammates' voices (\`snd_voipvolume\`) |
| Voice/Microphone Mode | Disabled, Push To Talk or Open Microphone |
| Voice Input Audio Device | Which microphone the game uses. Added in February 2024 |
| Hear My Own Voice | Plays your microphone back to you, for testing |
| Streamlined Push To Talk | Opens the recording device when the game starts instead of the first time you press the key |
| Microphone Trigger Threshold | How loud you must be before an open microphone transmits |

Two practical points. Set teammate voice volume so that a call is clear but does not drown out the game, and check it in a real match, because menu levels mislead. If your push-to-talk has a noticeable hitch the first time you use it in a session, Streamlined Push To Talk is the option built for that.

## The Music tab

Music is where most players can remove the most masking noise. The tab has a **Master Music Volume** and then a set of individual sliders: Main Menu, Round Start, Round Action, Round End, MVP, Bomb/Hostage, Ten Second Warning and Death Camera.

Since the 22 September 2026 update there is also a **Music Volumes For** selector with Competitive, Casual, Arms Race, Deathmatch and Rush, so each mode keeps its own values.

A sensible competitive layout:

1. Set **Round Start** and **Round Action** to zero, so nothing plays while you are listening for movement.
2. Keep **Ten Second Warning** audible at a low level. According to its tooltip it plays in the last ten seconds of the bomb countdown or of the round, which makes it a timing cue. The **Bomb/Hostage** music is a matter of taste.
3. Set **MVP** and **Round End** as you like; they play when the round is over. There is also an option to mute MVP music while players on both teams are still alive.
4. Leave Death Camera low so that it does not cover your teammates' calls right after you die.

## The Game Mode EQ tab

This tab assigns an EQ profile per mode: Competitive, Casual, Deathmatch and Arms Race, each set to Default, Natural, Crisp or Smooth. Valve's tooltip suggests the intended use: a gentler profile in loud modes such as Deathmatch and Arms Race to reduce ear fatigue, while keeping clarity in Casual or Competitive.

## Commands and old settings

| Command | Status in the current build |
|---|---|
| \`volume\` | Present, 0 to 1 |
| \`snd_voipvolume\` | Present, 0 to 2 |
| \`snd_mute_losefocus\` | Present. The variable behind Play Audio When Game In Background |
| \`snd_use_hrtf\` | Not present |
| \`voice_enable\` | Not present. Use the Voice/Microphone Mode setting |

Valve also removed a batch of legacy audio variables at launch that never had an effect in CS2, so audio lines copied from a CS:GO config mostly do nothing. In January 2026 the release notes recorded a reduction in audio output latency, with no setting attached to it.

The [audio settings tool](/cs2-audio-settings) builds the current variables into a block for your [autoexec](/guides/how-to-create-a-cs2-autoexec), and the [console command reference](/commands) lists what each one does.
`,
  faq: [
    { q: "What are the best CS2 audio settings for footsteps?", a: "No setting makes footsteps louder than other players hear them. What helps is removing things that mask them: stereo headphones with external surround processing off, round and action music at or near zero, and a master volume you can keep for a whole session. Crisp EQ emphasises mid and high frequencies, at the cost of harsher sound." },
    { q: "Is there an HRTF setting in CS2?", a: "No. The CS:GO variable snd_use_hrtf is not in the current build. CS2 always applies its built-in 3D processing; the controls you get are L/R Isolation and Perspective Correction." },
    { q: "What does L/R Isolation do?", a: "It blends between the default 3D mix and hard left/right panning. At 0% sounds are placed the physically accurate way. At 100% left and right are isolated, which Valve's tooltip warns can be positionally misleading." },
    { q: "Can I set different music volumes for Competitive and Deathmatch?", a: "Yes. Since September 2026 the Music tab has a Music Volumes For selector, so each game mode keeps its own set of music volumes. The Game Mode EQ tab does the same for EQ profiles." },
  ],
  sources: [
    { label: "CS2 audio settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_audio.xml" },
    { label: "CS2 English strings incl. Valve's audio tooltips (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "CS2 release notes, 22 September 2026: music volume per game mode", url: "https://store.steampowered.com/news/app/730/view/674006995886407685" },
    { label: "CS2 release notes, 21 January 2026: reduced audio output latency", url: "https://store.steampowered.com/news/app/730/view/511855214544814590" },
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
  ],
  relatedTools: ["cs2-audio-settings", "cs2-autoexec-generator", "cs2-keybind-generator", "cs2-console-commands"],
  relatedGuides: ["cs2-video-settings-explained", "how-to-create-a-cs2-autoexec", "best-cs2-settings-for-fps"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
