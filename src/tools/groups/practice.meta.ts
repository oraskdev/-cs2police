import type { ToolMeta } from "../types";
import { MAPS, POOL_SOURCES, TOTAL_CALLOUTS } from "@/content/maps";

const U = "2026-12-06";
const MAP_NAMES = MAPS.map((m) => m.name).join(", ");
const PERF_NOW = { label: "MDN Web Docs — Performance.now() and timer precision", url: "https://developer.mozilla.org/en-US/docs/Web/API/Performance/now" };
const WOODS = { label: "Woods et al. (2015), Factors influencing the latency of simple reaction time, Frontiers in Human Neuroscience 9:131", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4374455/" };
const POINTER = { label: "MDN Web Docs — Pointer events", url: "https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events" };
const STORAGE = { label: "MDN Web Docs — Window.localStorage", url: "https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage" };
const REDUCED = { label: "MDN Web Docs — prefers-reduced-motion", url: "https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion" };
const TOTALCS = { label: "Total CS — CS2 callouts for every map", url: "https://totalcsgo.com/callouts" };
const CSDB = { label: "CSDB — CS2 map callouts and map guides", url: "https://csdb.gg/maps/" };
const NO_GAME = "The trainer is an ordinary web page. It does not connect to Counter-Strike 2, read its memory or files, send input to it or run alongside it as an overlay, and it uses no game assets.";

export const practiceTools: ToolMeta[] = [
  {
    slug: "reaction-time-test",
    name: "Reaction Time Test",
    title: "Reaction Time Test: Measure Your Click Speed in ms",
    description: "Free reaction time test for CS2 players: five trials, average and best time in milliseconds, early-click detection and an honest note on device latency.",
    h1: "Reaction time test",
    category: "gameplay",
    department: "aim-academy",
    blurb: "Five trials, average and best in milliseconds, with early clicks caught.",
    keywords: ["reaction time test", "reaction test", "click reaction time", "reaction speed test", "cs2 reaction time"],
    summary: "Start the test, wait for the panel to turn green and say CLICK NOW, then click, tap or press Space as fast as you can. After five trials you get each time, your average and your best in milliseconds. The result includes delay from your browser, screen and input device, so use it to compare yourself with yourself.",
    howTo: [
      "Select the large panel, or focus it with Tab and press Space or Enter, to start the first trial.",
      "Wait while the panel is red and says “Wait for green”. The wait is random, between 1.5 and 4 seconds.",
      "When the panel turns green and says CLICK NOW, click, tap or press Space or Enter immediately.",
      "Repeat for all five trials. A click before the change is marked “Too early” and that trial is repeated.",
      "Read your average, best and slowest times, then select the panel again to run a fresh set.",
    ],
    sections: [
      { heading: "How the test measures your time", body: [
        "Each trial starts a random wait of 1.5 to 4 seconds so that you cannot learn the rhythm. When the wait ends, the panel changes colour and text in the same update, and the page takes a timestamp on the next animation frame, which is roughly when your browser paints the change. Your click, tap or key press takes a second timestamp from the browser’s high-resolution clock, and the difference is your time for that trial.",
        "Pointer input is read on press rather than on release, because waiting for the button to come back up would add the length of your click to the result. Responses that arrive before the change, or less than 100 ms after it, are treated as guesses and are not counted. That 100 ms cut-off is our own rule for filtering lucky anticipations, not a medical threshold.",
        "The average is the arithmetic mean of your five counted trials, rounded to the nearest millisecond. Best and slowest are the minimum and maximum, and the spread is the gap between them.",
      ] },
      { heading: "Why your number is relative, not absolute", body: [
        "A web page cannot see the whole chain between the signal and your finger. The colour change has to wait for the next screen refresh and for the panel’s own response time. Your mouse, keyboard or touchscreen reports at its own interval, the operating system and browser queue the event, and browsers deliberately coarsen their timers for security reasons. Together these add delay that this page cannot measure or subtract, typically tens of milliseconds, and the amount differs from one device to the next.",
        "That is why two people on different hardware should not compare results, and why a phone will usually read slower than a desktop with a high-refresh display. The useful comparison is you against you: same device, same browser, similar time of day.",
        "For context, a large laboratory study of simple visual reaction time (Woods and colleagues, 2015, 1,469 adults aged 18 to 65) reported a mean of 231 ms on its test computers, or 213 ms after correcting for measured hardware delay. That figure describes that study’s equipment and participants. It is not a target, and it is not a statement about Counter-Strike players.",
      ] },
      { heading: "What this does and does not tell you about CS2", body: [
        "The test measures simple reaction time: one expected signal, one response. Fights in CS2 involve recognising a target, deciding, moving the crosshair and controlling recoil, so crosshair placement, positioning and game sense usually matter more than a few milliseconds of raw reaction. Treat the result as a quick self-check, for example to notice that you are slower when tired, rather than as a rating of skill.",
      ] },
    ],
    examples: [
      { title: "Five trials", body: "Trials of 250, 230, 270, 240 and 260 ms give an average of (250 + 230 + 270 + 240 + 260) / 5 = 250 ms, a best of 230 ms, a slowest of 270 ms and a spread of 40 ms." },
      { title: "An early click", body: "If you click while the panel is still red, the trial shows “Too early” and is not added to your five. You repeat that trial, so one early click cannot improve or ruin your average." },
    ],
    faq: [
      { q: "What is a good reaction time?", a: "There is no single good number, because the result depends on your device as well as on you. In one large laboratory study, adults averaged 231 ms on the study’s computers (213 ms after correcting for hardware delay). Use your own earlier results on the same device as the benchmark." },
      { q: "Why is my time slower on my phone?", a: "Touchscreens, mobile browsers and 60 Hz displays generally add more delay than a desktop with a gaming mouse and a high-refresh monitor. The difference is hardware latency, not a change in you." },
      { q: "Can I use the keyboard instead of the mouse?", a: "Yes. Move focus to the test panel with Tab, then use Space or Enter to start and to respond. Holding the key down does not count as repeated presses." },
      { q: "Does a faster reaction time make me better at CS2?", a: "Only slightly. Simple reaction time is one small part of a fight. Crosshair placement, pre-aiming common angles, positioning and decision-making usually decide more duels." },
      { q: "Is anything recorded or uploaded?", a: "No reaction times leave your browser, and they are not saved between visits. The site only counts, in aggregate and without cookies, that the tool was used." },
    ],
    sources: [WOODS, PERF_NOW, POINTER],
    dataDeps: ["None — runs entirely in your browser"],
    updated: U,
    related: ["cs2-aim-trainer", "aim-accuracy-tracker", "cs2-sensitivity-converter", "cs2-crosshair-generator", "cs2-callout-trainer"],
    status: "live",
    tests: ["tests/unit/practice/reaction.test.ts"],
  },
  {
    slug: "cs2-aim-trainer",
    name: "CS2 Aim Trainer",
    title: "CS2 Aim Trainer: Free Browser Gridshot & Flick Practice",
    description: "Free browser aim trainer for CS2 players. Gridshot-style, flick and reaction modes, 30 or 60 second sessions, three target sizes, accuracy and time to hit.",
    h1: "CS2 aim trainer in your browser",
    category: "gameplay",
    department: "aim-academy",
    blurb: "Gridshot-style, flick and reaction drills with accuracy and time to hit.",
    keywords: ["cs2 aim trainer", "aim trainer", "browser aim trainer", "gridshot", "flick training", "mouse accuracy test"],
    summary: "Pick a mode, a target size and a 30 or 60 second session, then hit as many targets as you can. When time runs out you get hits, misses, accuracy, average time to hit and a score, and the session is saved in this browser so you can follow your progress. It is a generic mouse-accuracy drill on a plain background and does not interact with the game.",
    howTo: [
      "Choose a mode: Gridshot-style (three targets at once), Flick (one target at a random position) or Reaction (one target after a random pause).",
      "Choose a target size and a session length of 30 or 60 seconds.",
      "Select Start session and click or tap the targets. A click that hits nothing counts as a miss.",
      "If you cannot use a pointer comfortably, tick Keyboard mode and press the number shown on each target instead.",
      "Read your result when the clock reaches zero, then open the Aim Accuracy Tracker to see how it compares with earlier sessions.",
    ],
    sections: [
      { heading: "How sessions are scored", body: [
        "Every target records the moment it appears. When you hit it, the time to hit is the gap between that moment and your press, in milliseconds. A press inside the target’s circle is a hit; on touchscreens the circle is treated as 8 pixels wider to allow for finger size. Any other press inside the arena is a miss.",
        "Accuracy is hits divided by total presses, shown to one decimal place. Average time to hit is the mean of all your hit times in the session.",
        "Score rewards both accuracy and speed. Each hit is worth 100 points plus a speed bonus of up to 100 that falls in a straight line to zero at one second, and each miss costs 50 points. The total can never go below zero. Scores are only comparable between sessions with the same mode, target size, length and input method.",
      ] },
      { heading: "The three modes", body: [
        "Gridshot-style keeps three targets on screen and replaces each one the moment you hit it, so you are always moving to the next target. It trains fast, repeated target switching. Flick shows a single target that reappears somewhere else after each hit, which isolates one clean movement and click at a time. Reaction also shows one target, but it appears after a random pause of roughly half a second to a second, and clicking while the arena is empty counts as a miss, so it rewards patience as well as speed.",
        "Targets are placed at random positions that keep the whole circle inside the arena and away from other targets. Sizes are fixed in screen pixels (32, 48 and 68 pixels across), so a session on a phone and a session on a large monitor are different tasks.",
      ] },
      { heading: "What it is, and what it is not", body: [
        NO_GAME,
        "Because it runs in a browser, it also cannot reproduce your in-game sensitivity, field of view, movement or recoil. Use it as a warm-up for general mouse control and clicking discipline. For Counter-Strike itself, practise in the game’s own modes with your real settings.",
        "Nothing in the trainer animates: targets appear and disappear instantly, which also means there is nothing extra to switch off if you prefer reduced motion. Keyboard mode gives every target a number from 1 to 4 so that the drill can be completed without a pointer, and those sessions are labelled separately in your history.",
      ] },
    ],
    examples: [
      { title: "Scoring a short run", body: "Three hits at 400, 500 and 600 ms earn 160, 150 and 140 points (100 each plus bonuses of 60, 50 and 40). Two misses cost 100 points. Score: 160 + 150 + 140 − 100 = 350. Accuracy: 3 hits out of 5 presses = 60%. Average time to hit: 500 ms." },
      { title: "Why slow hits still count", body: "A hit that takes 1,400 ms earns the base 100 points with no bonus. It still raises your accuracy, which is why a calm, accurate session can outscore a rushed one with many misses." },
    ],
    faq: [
      { q: "Does this aim trainer connect to CS2?", a: "No. It is a web page with a plain background and round targets. It does not read from, write to or run on top of the game, and it cannot affect your matches or your account." },
      { q: "Will my CS2 sensitivity feel the same here?", a: "No. A browser uses your desktop pointer speed, not your in-game sensitivity or field of view. Treat the trainer as general mouse-control practice rather than a replica of in-game aiming." },
      { q: "Where are my results stored?", a: "In your browser’s local storage under the key cs2p:aim-history, up to the latest 200 sessions. They are not uploaded. You can export, import or delete them in the Aim Accuracy Tracker." },
      { q: "Can I use it on a phone or tablet?", a: "Yes. Tap the targets. Touch sessions use a slightly more forgiving hit area, and results are not comparable with mouse sessions." },
      { q: "Is there a keyboard-only way to play?", a: "Yes. Turn on Keyboard mode and each target shows a number from 1 to 4; press that key to hit it. Escape ends the session early." },
    ],
    sources: [POINTER, PERF_NOW, STORAGE, REDUCED],
    dataDeps: ["None — runs entirely in your browser", "Browser localStorage (cs2p:aim-history)"],
    updated: U,
    related: ["aim-accuracy-tracker", "reaction-time-test", "cs2-sensitivity-converter", "cs2-crosshair-generator", "cs2-callout-trainer"],
    status: "live",
    tests: ["tests/unit/practice/aim.test.ts"],
  },
  {
    slug: "aim-accuracy-tracker",
    name: "Aim Accuracy Tracker",
    title: "Aim Accuracy Tracker: Chart Your Aim Training Progress",
    description: "Track your aim trainer progress: accuracy and time-to-hit charts, a 7-session moving average, personal bests per mode, and JSON export and import.",
    h1: "Aim accuracy tracker",
    category: "gameplay",
    department: "performance-lab",
    blurb: "Charts, moving averages and personal bests from your aim trainer sessions.",
    keywords: ["aim accuracy tracker", "aim progress tracker", "aim training stats", "track aim improvement", "aim trainer history"],
    summary: "This page reads the sessions you have played in the CS2Police aim trainer from your browser and turns them into a progress report: a table of every session, charts of accuracy and average time to hit, a 7-session moving average and your personal bests in each mode. If you have not played a session yet, it says so and shows nothing invented.",
    howTo: [
      "Play at least one session in the CS2 Aim Trainer on this device and browser.",
      "Open this page. Your sessions load automatically from browser storage.",
      "Choose a single mode in the Show mode menu so that the trend compares like with like.",
      "Read the moving-average line rather than individual dots to judge whether you are improving.",
      "Use Export JSON to back up your history or move it to another browser, and Import JSON to load it there.",
    ],
    sections: [
      { heading: "What the tracker shows", body: [
        "The sessions table lists every saved session, newest first, with its mode, target size, length, input method, hits, misses, accuracy, average time to hit and score. Personal bests are worked out separately for each mode: highest score, highest accuracy and lowest average time to hit. A session in which you hit nothing has no time to hit, so it can never set a best time.",
        "Accuracy and time to hit are drawn as two separate charts, each with its own vertical axis, because they are measured in different units and a shared axis would be misleading. Each dot is one session, in the order you played them. Hover or tap a chart to read the exact values for a session.",
      ] },
      { heading: "How the 7-session moving average works", body: [
        "A single session is noisy: a lucky run or one bad start can move accuracy by several points. The line on each chart is a trailing moving average, which is the mean of that session and up to six sessions before it. For your first six sessions it averages however many exist so far, so the line starts at your first result and becomes steadier as history builds up.",
        "For example, accuracies of 70, 72, 74, 76, 78, 80 and 82 percent give a seventh-session average of 76 percent. If the eighth session is 84 percent, the window drops the first value and the average becomes 78 percent. A rising accuracy line or a falling time-to-hit line over a few weeks is a more reliable sign of progress than any one score.",
      ] },
      { heading: "Limits you should know about", body: [
        "The history lives in this browser’s local storage only. It is not tied to an account, it is not uploaded, and clearing your browser data or using a private window will remove it, so export a backup if you care about it. The store keeps your latest 200 sessions.",
        "Sessions played with different modes, target sizes, lengths, devices or input methods are not directly comparable, and the page warns you when a chart mixes them. Imported files are checked entry by entry: anything that is not a valid session is ignored, and a session that is already present is not added twice.",
      ] },
    ],
    examples: [
      { title: "Reading a trend", body: "Eight flick sessions with accuracies of 70, 72, 74, 76, 78, 80, 82 and 84 percent produce a moving average of 76 percent at session seven and 78 percent at session eight: a steady two-point rise even though no single session looks dramatic." },
    ],
    faq: [
      { q: "Why is the tracker empty?", a: "It only shows sessions saved by the aim trainer in this browser. If you have not finished a session here, or you cleared your browser data, there is nothing to display. Play a session and come back." },
      { q: "Can I move my history to another device?", a: "Yes. Select Export JSON on the old device, transfer the file, then select Import JSON on the new one. Existing sessions are kept and duplicates are skipped." },
      { q: "Why two charts instead of one?", a: "Accuracy is a percentage and time to hit is in milliseconds. Putting both on one chart needs two different vertical scales, which makes lines appear to cross or move together when they do not." },
      { q: "Does clearing history affect anything else?", a: "No. It deletes only the aim session list stored under cs2p:aim-history in this browser. It cannot be undone unless you exported a backup first." },
    ],
    sources: [STORAGE, { label: "NIST/SEMATECH e-Handbook of Statistical Methods — Single moving average", url: "https://www.itl.nist.gov/div898/handbook/pmc/section4/pmc421.htm" }],
    dataDeps: ["Browser localStorage (cs2p:aim-history) written by the CS2 Aim Trainer"],
    updated: U,
    related: ["cs2-aim-trainer", "reaction-time-test", "cs2-sensitivity-converter", "cs2-gameplay-review", "cs2-crosshair-generator"],
    status: "live",
    tests: ["tests/unit/practice/aim.test.ts"],
  },
  {
    slug: "cs2-map-callouts",
    name: "CS2 Map Callouts Finder",
    title: "CS2 Map Callouts Finder: Search Every Callout by Name",
    description: `Search ${TOTAL_CALLOUTS} CS2 callouts across ${MAPS.length} maps. Type a callout name to see which map it is on, which part of the map, and a plain description.`,
    h1: "CS2 map callouts finder",
    category: "gameplay",
    department: "map-academy",
    blurb: "Type a callout name to see which map it is on and where it is.",
    keywords: ["cs2 callouts", "cs2 map callouts", "callout finder", "what is heaven cs2", "cs2 callout names", "mirage callouts", "inferno callouts"],
    summary: `Type any callout you heard in a match, such as Heaven, Banana or Squeaky, and the finder lists every map that uses that name, the part of the map it belongs to and a one-sentence description of where it is. It covers ${TOTAL_CALLOUTS} verified callouts on ${MAPS.length} maps and links to a full page for each map.`,
    howTo: [
      "Type a callout name, or part of one, in the search box. Results update as you type.",
      "Optionally pick a map to narrow the results, or pick a map with an empty search to list all of its callouts.",
      "Read the area badge and description to see where the position is, and check the “Also called” line for alternative names.",
      "Follow the map link to see the callout on our schematic alongside the rest of that map.",
    ],
    sections: [
      { heading: "What the finder covers", body: [
        `The database contains the maps in the current Active Duty pool and popular reserve maps: ${MAP_NAMES}. Each map has between 30 and 40 entries, chosen from the names players use most often: spawns, bombsites, the main routes between them and the best-known pieces of cover.`,
        "Every entry has a name, any alternative names we could confirm, one of five areas (T side, Mid, A site, B site or CT side) and a single sentence that says where the position is in relation to its neighbours. The same data draws the schematics on the map pages and supplies the questions in the callout trainer, so the three always agree.",
      ] },
      { heading: "How search and ranking work", body: [
        "Search ignores capital letters, punctuation and apostrophes, so “snipers nest” finds Sniper’s Nest. Results are ranked in a fixed order: an exact match on the name first, then an exact match on an alternative name, then names and alternative names that start with what you typed, then those that contain it, and finally descriptions that contain it (for searches of three letters or more). Ties are sorted by map name.",
        "The same word often means different places on different maps. Heaven, Connector, Pit and Short all appear on several maps, which is exactly why a finder is useful: the result list shows each one with its own map and description.",
      ] },
      { heading: "How the callouts were verified", body: [
        "Callouts are community language, not official terminology, and they vary between regions, teams and skill levels. To avoid inventing names, we only list a callout when it appears in at least two independent published callout references, and we wrote every description ourselves from the relationships those references agree on.",
        "That rule means some rarely used or team-specific names are missing, and it is the reason a search can honestly return no result. If your team uses a different word for a spot, keep using it: the best callout is the one all five players understand.",
      ] },
    ],
    faq: [
      { q: "What is a callout in CS2?", a: "A callout is a short, agreed name for a position on a map, such as Banana on Inferno or Jungle on Mirage. Players use callouts in voice chat to tell teammates where enemies are quickly." },
      { q: "Why does the same callout appear on several maps?", a: "Names like Heaven, Connector, Pit and Short describe a type of place, so many maps have one. The finder lists each with its map so you can see which one is meant." },
      { q: "Are these official Valve callouts?", a: "No. CS2 shows some location names in-game, but most callouts are community terms. This list uses names confirmed in at least two published callout references and is not affiliated with Valve." },
      { q: "Which maps are included?", a: `${MAP_NAMES}. That is the seven-map Active Duty pool as of the July 2026 update plus three popular reserve maps.` },
      { q: "A callout I use is missing. Why?", a: "We leave out names we could not confirm in two sources rather than guess. Regional and team-specific callouts are the most likely to be missing." },
    ],
    sources: [TOTALCS, CSDB, ...POOL_SOURCES],
    dataDeps: [`CS2Police map callout data (${TOTAL_CALLOUTS} callouts, ${MAPS.length} maps), bundled with the page`],
    updated: U,
    related: ["cs2-callout-trainer", "cs2-round-timers", "cs2-gameplay-review", "cs2-aim-trainer", "reaction-time-test"],
    status: "live",
    tests: ["tests/unit/practice/callouts.test.ts", "tests/unit/practice/maps.test.ts"],
  },
  {
    slug: "cs2-callout-trainer",
    name: "CS2 Callout Trainer",
    title: "CS2 Interactive Map Callout Trainer: Quiz Every Map",
    description: `Learn CS2 callouts with an interactive map quiz. Pick one of ${MAPS.length} maps, see a highlighted zone on our schematic and choose its name from four options.`,
    h1: "CS2 Interactive Map Callout Trainer",
    category: "gameplay",
    department: "map-academy",
    blurb: "Interactive map quiz: name the highlighted zone, build a streak.",
    keywords: ["cs2 callout trainer", "cs2 interactive map", "cs2 callout quiz", "learn cs2 callouts", "cs2 map quiz", "interactive map callouts"],
    summary: "Pick a map and the trainer highlights one zone at a time on an original schematic. Choose the correct callout from four options to score a point and extend your streak, then read a one-sentence description of the position. A 10-question round takes about two minutes and works with mouse, touch or the keys 1 to 4.",
    howTo: [
      "Choose a map and a quiz length: 10 questions, 20 questions or every callout on the map.",
      "Select Start quiz. One zone on the schematic is highlighted and marked with a question mark.",
      "Pick the callout you think it is by clicking or tapping an option, or by pressing 1, 2, 3 or 4.",
      "Read the feedback and description, then select Next question (or press Enter).",
      "At the end, check your score and longest streak, review the map page for anything you missed and play again.",
    ],
    sections: [
      { heading: "How the quiz works", body: [
        "At the start of a round the trainer shuffles the chosen map’s callouts and takes as many as you asked for, so no zone is asked twice in the same round. For each question it adds three wrong options drawn at random from the other callouts on the same map, then shuffles the four. The correct name always appears exactly once and no option is repeated.",
        "Because the wrong options come from the same map, they are plausible: on Mirage you may have to tell Jungle from Connector or Firebox from Sandwich. Your score is the number of correct answers, your streak counts correct answers in a row and resets on a mistake, and the best streak of the round is kept for the result screen.",
      ] },
      { heading: "About the interactive maps", body: [
        "The diagrams are original schematics drawn by CS2Police from our own grid data: rounded boxes for named positions and straight lines for the routes between them, with T Spawn at the bottom and CT Spawn at the top. They are labelled “Schematic — not to scale” because they show how positions connect, not real distances, angles or sightlines, and they are not the in-game radar.",
        "That abstraction is deliberate. A schematic teaches the order of positions along a route, which is what a callout needs to convey in voice chat, and it keeps the quiz readable on a phone. Once the names are familiar, load the map in a private match and walk the same routes to attach each name to the real place.",
      ] },
      { heading: "Getting the most from it", body: [
        "Start with the map you play most and the 10-question length. Repeat until you can finish a round without a mistake, then switch to every callout on the map. Short, frequent rounds work better than one long session, because recalling a name after a gap is what makes it stick.",
        "The trainer is a study aid for use between matches. It does not run during a game, does not connect to CS2 and cannot see your matches. Callouts also differ between teams and regions, so if your teammates use another word for a position, their word is the right one for that team.",
      ] },
    ],
    faq: [
      { q: "Which maps can I practise?", a: `${MAP_NAMES}: the seven Active Duty maps as of the July 2026 update and three popular reserve maps.` },
      { q: "Are the maps the real CS2 radar images?", a: "No. They are original, simplified schematics drawn by CS2Police and marked as not to scale. We do not use Valve’s radar images or any game art." },
      { q: "Can I use the trainer with only a keyboard?", a: "Yes. Press 1 to 4 to choose an option, or Tab to an option and press Enter. After you answer, focus moves to the Next question button, so Enter continues." },
      { q: "Do the wrong answers ever include the right one twice?", a: "No. Each question has four different names and the correct one appears once. This is covered by an automated test that checks every callout on every map." },
      { q: "Is my score saved?", a: "No. Scores and streaks last for the current round only and are not stored or uploaded." },
    ],
    sources: [TOTALCS, CSDB, ...POOL_SOURCES],
    dataDeps: [`CS2Police map callout data (${TOTAL_CALLOUTS} callouts, ${MAPS.length} maps), bundled with the page`],
    updated: U,
    related: ["cs2-map-callouts", "cs2-round-timers", "cs2-gameplay-review", "reaction-time-test", "cs2-aim-trainer"],
    status: "live",
    tests: ["tests/unit/practice/callouts.test.ts", "tests/unit/practice/maps.test.ts"],
  },
];
