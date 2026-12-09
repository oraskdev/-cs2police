import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-record-cs2-gameplay",
  title: "How to Record CS2 Gameplay: Steam Recording and Demos",
  description: "Record CS2 with Steam Game Recording in background or on-demand mode, or record nothing at all and replay the match demo. Which to use and how to keep it light.",
  category: "settings",
  summary: "There are two different ways to capture CS2. Steam Game Recording saves video of your screen, either constantly in the background or only when you ask. Match demos record the game itself, so you can replay any round from any angle without recording video at all. Use demos for review and video recording for clips to share.",
  body: `## Video or demo?

| | Video recording | Match demo |
|---|---|---|
| What it captures | What was on your screen | The game state: every player, every grenade |
| Can you change the camera later? | No | Yes, watch from any player or free camera |
| Disk space | Large | Small |
| Performance cost while playing | Some, depends on settings | None for official match demos, which Valve records on the server |
| Good for | Sharing clips | Reviewing your play, checking a suspicious round |

If your goal is to improve or to look at a round again, you do not need to record anything. Official matches can be downloaded as demos; our guide to [watching and downloading demos](/guides/how-to-watch-and-download-cs2-demos) explains how.

## Option 1: Steam Game Recording

Steam has a built-in recorder. Steam Support's page on it describes where to find it and how it works.

### Turn it on

Open **Steam > Settings > Game Recording**, or open the Steam overlay during a game and use its Game Recording section. You choose between:

- **Record in Background:** Steam keeps a rolling recording whenever you play, and you can save the part you want afterwards. You can reduce how many minutes are kept and the recording quality in the same settings.
- **Record on Demand:** Steam records only when you start a recording with the shortcut shown in the settings.

Background recording is the easiest way to never miss a clip, but it uses disk space and some system resources all the time you play. On-demand recording only costs anything while it is running.

### Keep it light

- Lower the recording quality if you notice your frame rate drop while recording.
- Store recordings on a drive other than the one CS2 is on if you can.
- Do not run Steam's recorder and another recorder at the same time.

### Save and share a clip

After a match, open the recording from Steam's recording view, trim it to the moment you want and save or share the clip. Clips are ordinary video files once exported.

## Option 2: GPU software and Windows

The NVIDIA app, AMD Software and Windows' Xbox Game Bar can also record and save recent gameplay. They work in the same way as Steam's background recording. Use one recorder, not several. Some of them draw an overlay; if you have overlay problems see [fixing overlay problems](/guides/fix-cs2-overlay-and-notification-problems).

## Option 3: replay the demo and record that

If you want a clip of a round you did not record, download the match demo, play it back and record the playback with any of the recorders above. You can choose any player's view and slow the playback down. This costs nothing during the match itself.

The console command \`playdemo\` plays a demo file, and \`demoui\` opens the demo playback controls. The \`record\` command exists in the current build but is flagged as cheat-protected in the console command dump, so for official matches rely on the downloadable demo instead. Mark interesting moments with the [demo bookmarks tool](/cs2-demo-bookmarks) while you watch.

## Recording for a report

If you are recording because you suspect someone of cheating, the match demo is better evidence than a screen recording: it shows the suspect's own view. Use the in-game report button during or after the match. Our [evidence organiser](/cs2-report-evidence-organizer) helps you note round numbers and ticks privately. Do not publish accusations; reports go to Valve.

## Will recording affect my FPS?

Any video recorder needs some GPU or CPU time to encode. Modern graphics cards have dedicated encoders, so the cost is usually small, but it is not zero. Measure it: compare frame times with the recorder off and on using the game's performance display, explained in our guide to [showing FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2).
`,
  faq: [
    { q: "How do I record CS2 with Steam?", a: "Open Steam > Settings > Game Recording and choose Record in Background or Record on Demand. Clips can be trimmed and saved from Steam's recording view." },
    { q: "Do I need to record to review my matches?", a: "No. Official matches can be downloaded as demos, which let you replay every round from any player's view." },
    { q: "Does Steam Game Recording lower FPS?", a: "It uses some GPU or CPU time while recording. Lower the recording quality if you notice a drop, and measure frame times with and without it." },
  ],
  sources: [S.recordingFaq, S.gameRecording, S.commands],
  relatedTools: ["cs2-demo-bookmarks", "cs2-demo-timeline-viewer", "cs2-report-evidence-organizer", "cs2-gameplay-review"],
  relatedGuides: ["how-to-watch-and-download-cs2-demos", "how-to-review-your-own-cs2-demos", "fix-cs2-overlay-and-notification-problems"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
