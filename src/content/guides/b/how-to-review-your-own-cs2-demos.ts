import type { Guide } from "../types";

export const guide: Guide = {
  slug: "how-to-review-your-own-cs2-demos",
  title: "How to Review Your Own CS2 Demos: A 20-Minute Method",
  description: "How to review your own CS2 demos: download a match from the Watch tab, control playback, and use a simple checklist to find the mistakes that repeat.",
  category: "gameplay",
  summary: "Download the match from the Watch tab under Your Matches, open it, and watch only your deaths and the rounds your team lost. For each death, write down one cause from a short list: position, crosshair placement, utility, timing or trade. After two or three matches the same cause will appear again and again, and that is what to practise next.",
  body: `## Why review at all

Playing more matches repeats your habits. Reviewing shows you what they are. Most players who feel stuck are losing rounds to the same two or three mistakes, and they cannot see them in the moment because they are busy playing.

A review does not need to be long or clever. Twenty minutes on one lost match, with a pen, is enough to find something specific to work on.

## Step 1: get the demo

1. Open the **Watch** tab from the main menu.
2. Select **Your Matches**. Recent official matches are listed with the score and map.
3. Select a match and press **Download**. Since October 2026 the viewer shows a download progress bar.
4. When it is finished, the match is listed under **Downloaded**. Open it from there.

The same screen offers **Watch Highlights** and **Watch Your Lowlights**, which jump through your kills or your deaths automatically. Lowlights are a quick way to start if you have little time. There is also an option to copy a sharing code for the match, which you can send to a friend.

## Step 2: control playback

Enable the console under **Settings > Game > Enable Developer Console**, then type \`demoui\` to open the playback panel. It has a timeline, play and pause, and speed buttons. Since May 2024 the timeline shows indicators for kill and death events, and a highlight mode shows only the kills and deaths of the active player, so you can jump straight to them.

Commands that exist in the current build:

| Command | What it does |
|---|---|
| \`demoui\` | Opens or closes the playback panel |
| \`demo_pause\`, \`demo_resume\`, \`demo_togglepause\` | Pause control |
| \`demo_timescale 2\` | Playback speed; 1 is normal, lower values are slow motion |
| \`demo_gototick\` | Jumps to a tick number |
| \`demo_info\` | Prints information about the demo |
| \`playdemo\` | Plays a demo file by name |
| \`spec_show_xray 1\` | Shows player outlines through walls while spectating |

Three recent improvements make this easier than it used to be. The camera was decoupled from playback in April 2024, and since October 2026 you can click and drag to move the camera and use the free and chase cameras while paused. That lets you stop at the moment of a death and look at the situation from above.

One limit to be aware of: since 9 September 2026 chat is encrypted in demo files, and team chat is no longer readable during playback.

## Step 3: watch your deaths first

Go to your first death. Rewind about fifteen seconds and watch it once at normal speed from your own point of view, without X-ray. Then ask one question: **what would have had to be different for me to survive or get the kill?**

Assign one cause from this list. Only one, the earliest that applies.

| Cause | Signs in the demo |
|---|---|
| Position | You were somewhere with no cover, visible from two angles at once, or with no way to fall back |
| Crosshair placement | Your crosshair was at body or floor height, or pointed at a wall, when the opponent appeared, and you had to make a large movement |
| Movement | You were still moving when you fired, or you peeked wide when a small step was enough |
| Utility | You had grenades that would have made the fight safer and did not use them, or a teammate's flash would have helped and nobody asked |
| Timing | You peeked alone before your team was ready, or stayed in a spot after the other team knew you were there |
| Trade | A teammate died and nobody was close enough to trade the kill, or you were the one too far away |
| Information | A call or a sound told you where the opponent was and you did not act on it, or you gave no call |
| Aim | You were set up correctly, saw the opponent first and missed |

Now turn X-ray on and watch the same fifteen seconds again. See where the opponent came from and whether your team could have known. This second viewing often changes the answer from "aim" to "position" or "information".

Note the round number, the cause and three or four words. The [demo bookmarks tool](/cs2-demo-bookmarks) is built for exactly this: it stores round, time and a note so you can find the moment again, and the [gameplay review tool](/cs2-gameplay-review) turns a set of notes into a tally by cause.

## Step 4: watch two or three lost rounds as a whole

Deaths show individual mistakes. Lost rounds show team ones. Pick rounds that were close and watch from the freeze time with the free camera or the overview.

Questions to ask:

1. **Economy.** Did everyone buy the same kind of round? A split buy is visible immediately in the freeze time. The [economy guide](/guides/cs2-economy-guide) covers the decision.
2. **Plan.** Could you tell, watching, what the team was trying to do? If five players went five ways, the round was lost before the first shot.
3. **Utility.** How many grenades were still unused when the round ended?

## Step 5: count, then choose one thing

After one match you will have ten to twenty notes. Count them by cause. One or two categories will usually stand out, and for many players "aim" turns out to be a smaller share than expected.

Choose the largest category and turn it into one concrete practice target:

| Largest cause | What to practise |
|---|---|
| Crosshair placement | Five-minute walk-throughs keeping the crosshair at head height on each corner |
| Position | Learn two safer positions per bomb site, using [callouts](/guides/cs2-map-callouts-how-to-learn-them) to name them |
| Utility | Three grenades per map, as described in [how to practice in CS2](/guides/how-to-practice-in-cs2) |
| Timing and trades | Play closer to a teammate for a week, and say when you are about to peek |
| Movement | Stop-and-shoot drills against a wall |
| Aim | A fixed warm-up routine, tracked over several weeks |

Work on that one thing for a week, then review another match and count again. If the category has shrunk, move to the next.
`,
  faq: [
    { q: "How do I download my CS2 match demo?", a: "Open the Watch tab in the main menu, go to Your Matches, select the match and press Download. When it has finished it appears under Downloaded and can be opened from there." },
    { q: "How do I open the demo controls in CS2?", a: "Type demoui in the console while a demo is playing. The panel has a timeline, play and pause, and speed controls. Console commands such as demo_pause, demo_resume, demo_timescale and demo_gototick do the same things." },
    { q: "What is TrueView in CS2 demos?", a: "TrueView is a playback mode Valve added in November 2025 that tries to recreate more accurately what the player experienced on their own screen. It is controlled by cl_demo_predict: 0 off, 1 only when the demo version matches the game, 2 always." },
    { q: "Can I use X-ray when reviewing my own demo?", a: "Yes. In a demo, spectator X-ray shows player outlines through walls, which is useful for understanding where opponents really were. Turn it off when you want to judge a decision with only the information you had at the time." },
  ],
  sources: [
    { label: "CS2 console command dump, live build: demo commands (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/commands.txt" },
    { label: "CS2 console variable dump, live build: cl_demo_predict, spec_show_xray (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "CS2 English strings: Watch tab labels (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "Valve: TrueView, 5 November 2025", url: "https://store.steampowered.com/news/app/730/view/578276333072678918" },
    { label: "CS2 release notes, 14 October 2026: demo viewer improvements", url: "https://store.steampowered.com/news/app/730/view/687519694976975304" },
    { label: "CS2 release notes, 23 May 2024: demo timeline kill and death indicators, highlight mode", url: "https://store.steampowered.com/news/app/730/view/4177730135016140040" },
    { label: "CS2 release notes, 27 September 2023: demo playback at launch", url: "https://store.steampowered.com/news/app/730/view/3747614808335403091" },
  ],
  relatedTools: ["cs2-demo-bookmarks", "cs2-gameplay-review", "cs2-round-timers", "cs2-economy-calculator"],
  relatedGuides: ["how-to-practice-in-cs2", "cs2-map-callouts-how-to-learn-them", "cs2-economy-guide"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
