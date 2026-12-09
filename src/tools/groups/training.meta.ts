import type { ToolMeta } from "../types";
import { LINEUPS } from "@/content/lineups/data";
import { LINEUP_SOURCE } from "@/content/lineups/types";

const U = "2026-12-09";
const NONE = "None — runs in your browser";
const POINTER_LOCK = { label: "MDN Web Docs — Pointer Lock API", url: "https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API" };
const POINTER = { label: "MDN Web Docs — Pointer events", url: "https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events" };
const CANVAS = { label: "MDN Web Docs — Canvas API", url: "https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API" };
const ANN = { label: "ReneRebsdorf/CS2-annotations — curated CS2 utility lineups (MIT licence)", url: LINEUP_SOURCE.url };
const WORKSHOP = { label: "CS2-annotations Steam Workshop collection (in-game map guides)", url: LINEUP_SOURCE.workshop };
const ANN_CMDS = { label: "CS2-annotations contributing guide — how lineups are recorded with annotation_create", url: "https://github.com/ReneRebsdorf/CS2-annotations/blob/main/CONTRIBUTING.md" };
const DATA = "Vendored snapshot of ReneRebsdorf/CS2-annotations (MIT), taken 2026-12-09";

const count = (type?: string) => LINEUPS.filter((l) => !type || l.type === type).length;
const maps = (type?: string) => new Set(LINEUPS.filter((l) => !type || l.type === type).map((l) => l.map)).size;

const ILLUSTRATIVE = "Every pattern in this drill is an illustrative training pattern drawn by CS2Police from a simple formula. It is not the exact in-game spray of any Counter-Strike 2 weapon, and we make no claim that it is. Before building the drill we looked for per-bullet spray data that we could use with a clear licence and a verifiable origin. The open-source trainers we checked either did not say where their numbers came from or took them from a recoil macro script, so we did not use them.";
const NO_GAME = "The drill is an ordinary web page. It does not connect to Counter-Strike 2, read its memory or files, send input to it or run alongside it, and it contains no macro, script or automation that could be used in a match. Pointer Lock only hides and holds the cursor inside this browser tab, and pressing Escape releases it.";

export const trainingTools: ToolMeta[] = [
  {
    slug: "cs2-recoil-control-trainer",
    department: "aim-academy",
    name: "Recoil Control Trainer",
    title: "CS2 Recoil Control Trainer: Pull-Down Practice Online",
    description: "Free browser recoil control drill: hold to fire, pull against an illustrative climb and sway, and get a score from how far each bullet lands from the target.",
    h1: "CS2 recoil control trainer",
    category: "gameplay",
    blurb: "Hold to fire and pull down against the climb. Scored per bullet, three difficulties.",
    keywords: ["cs2 recoil control trainer", "recoil control practice", "spray control training", "recoil trainer online", "cs2 spray control"],
    summary: "Press Start, then hold the mouse button to fire a spray. A crosshair drifts up and sideways with every shot, and your job is to pull the mouse the other way so it stays on the blue target. When the spray ends you get a score out of 100 from how far each bullet landed from the target. The patterns are illustrative training patterns, not the exact in-game sprays.",
    howTo: [
      "Choose a pattern, a difficulty and a drill sensitivity that feels like a comfortable arm or wrist movement.",
      "Select Start drill. On a desktop the cursor is locked inside the drill; press Escape at any time to release it.",
      "Hold the left mouse button (or keep a finger on a touchscreen) to fire, and pull down and sideways to keep the white crosshair on the blue circle.",
      "Let go at any time to stop. Unfired bullets score zero, so a full spray is the goal.",
      "Read the score and the per-bullet chart, then go again or raise the difficulty.",
    ],
    sections: [
      { heading: "How the drill and the score work (methodology)", body: [
        "Each pattern is a list of recoil offsets, one per bullet. While you hold the button, a new bullet is fired every interval (100 ms for the rifle-style pattern at Normal), and between bullets the crosshair slides smoothly towards the next offset so you can see the drift coming. Your mouse movement is added to the crosshair in the opposite direction, so a perfect pull keeps it exactly on the target.",
        "When a bullet fires, the drill measures the distance between where the crosshair is and the centre of the target, in drill units (the drill area is 600 by 450 units at any screen size). A bullet inside the hit circle scores a full point. Outside it, the point falls in a straight line to zero at four times the circle’s radius. Your score is the total divided by the number of bullets in the pattern, times 100, rounded to one decimal place. Bullets you never fire count as zero, which is why letting go early lowers the score.",
        "Difficulty changes three things. Easy shrinks the kicks to 70 percent, slows the fire rate by 40 percent and uses a 24-unit circle. Normal uses the full pattern and a 16-unit circle. Hard enlarges the kicks by 25 percent, fires 10 percent faster, shrinks the circle to 10 units and adds small random kicks that change on every spray, so you have to react instead of replaying a memorised path.",
      ] },
      { heading: "Illustrative patterns, not in-game sprays", body: [
        ILLUSTRATIVE,
        "That is why the patterns have descriptive names (rifle-style, SMG-style, steady climb) rather than weapon names. What transfers to the game is the skill itself: starting the pull at the first shot, matching its speed to the climb, and correcting sideways when the pattern turns. To learn a specific weapon’s real spray, practise in the game’s own practice mode with your real settings.",
      ] },
      { heading: "Fair play and accessibility", body: [
        NO_GAME,
        "The drill needs a pointer: a mouse, trackpad or touchscreen. There is no keyboard-only version, because the exercise is the pointer movement itself; the reaction time test and the callout quiz on this site work with the keyboard. Drill sensitivity only scales how far the crosshair moves per pixel of mouse movement in this tab and has no connection to your in-game sensitivity.",
      ] },
    ],
    examples: [
      { title: "Scoring a short spray", body: "On Normal the circle radius is 16 units. A bullet 10 units off scores 1 point, one 32 units off scores 1 − (32 − 16) / 48 = 0.67, and one 64 units off scores 0. If those were the only three bullets fired from a 20-bullet steady climb, the score would be (1 + 0.67 + 0) / 20 × 100 = 8.3." },
      { title: "Why a full spray matters", body: "Twenty bullets that each land 20 units off score 0.92 each, giving 91.7. Stopping after ten perfect bullets gives only 50, because the ten unfired bullets score zero." },
    ],
    faq: [
      { q: "Is this the real CS2 AK-47 or M4 spray pattern?", a: "No. Every pattern here is an illustrative training pattern made from a simple formula. We could not find per-bullet spray data with a clear licence and origin, so we do not claim to reproduce any weapon." },
      { q: "Can this be used as a macro or no-recoil script?", a: "No. It is a web page that only reads your mouse inside this browser tab. It sends nothing to the game or to your system and contains no automation." },
      { q: "Why does the cursor disappear when I start?", a: "The drill uses the browser’s Pointer Lock feature so long downward pulls do not hit the edge of the screen. Press Escape to get the cursor back at any time." },
      { q: "Does it work on a phone?", a: "Yes. Keep your finger down to fire and drag to pull against the drift. Touch results are not comparable with mouse results." },
      { q: "Is my score saved?", a: "Sprays of five or more bullets are saved in this browser. If you are signed in they are also saved to your account, after a plausibility check, so they appear in your Training Academy progress." },
    ],
    sources: [POINTER_LOCK, POINTER, CANVAS],
    dataDeps: [NONE],
    updated: U,
    related: ["cs2-spray-pattern-trainer", "cs2-aim-trainer", "reaction-time-test", "aim-accuracy-tracker", "cs2-sensitivity-converter"],
    status: "live",
    tests: ["tests/unit/training/recoil.test.ts", "tests/unit/training/kinds.test.ts"],
  },
  {
    slug: "cs2-spray-pattern-trainer",
    department: "aim-academy",
    name: "Spray Pattern Trainer",
    title: "CS2 Spray Pattern Trainer: Trace the Pull-Down Path",
    description: "Learn a spray's shape by tracing its compensation path with your mouse, guide on or from memory. Illustrative patterns, scored per bullet.",
    h1: "CS2 spray pattern trainer",
    category: "gameplay",
    blurb: "Trace a spray's pull-down path with the guide on, then from memory.",
    keywords: ["cs2 spray pattern trainer", "spray pattern practice", "learn spray pattern", "spray transfer drill", "recoil pattern trainer"],
    summary: "This drill teaches the shape of a spray rather than reacting to it. A dotted guide shows the path your mouse has to travel to cancel the recoil, and a marker moves along it at the fire rate while you hold the button. Follow the marker with your cursor, then switch the guide off and draw the path from memory. Patterns are illustrative training patterns, not the exact in-game sprays.",
    howTo: [
      "Choose a pattern and a difficulty. Leave the guide path on for your first few runs.",
      "Select Start trace. On a desktop the cursor is locked inside the drill; press Escape to release it.",
      "Hold the left mouse button and follow the yellow marker as it moves down the guide path. Let go to stop.",
      "Check the per-bullet chart to see where you fell behind or overshot.",
      "Turn the guide off and trace the same pattern from memory. The path is revealed when the spray ends.",
    ],
    sections: [
      { heading: "How tracing is measured (methodology)", body: [
        "The guide path is the recoil pattern turned upside down: the movement that would cancel the drift. At each bullet the drill compares the position of your cursor with the position of the marker at that moment and records the distance in drill units. The drill area is always 600 by 450 units, whatever the size of your screen, so distances are comparable between devices of different sizes.",
        "Scoring is the same as in the recoil control trainer. A bullet within the hit circle (24, 16 or 10 units on Easy, Normal and Hard) scores a full point, the point falls to zero at four times the radius, and the total is divided by the number of bullets in the pattern. Letting go early leaves the remaining bullets at zero.",
        "Unlike the recoil trainer, the tracing drill never adds random kicks, even on Hard. The point is to learn one fixed shape until you can draw it without the guide, so the same pattern and difficulty always give exactly the same path.",
      ] },
      { heading: "Illustrative patterns and why we label them", body: [
        ILLUSTRATIVE,
        "Learning a fixed shape and then reproducing it from memory is the skill that matters, and it is the same whichever pattern you practise on. When you want a particular weapon’s real pattern, use the game’s own practice mode.",
      ] },
      { heading: "Fair play", body: [
        NO_GAME,
        "Tracing results are saved in this browser, and to your account if you are signed in, under a separate “spray pattern” category so they never mix with recoil control scores.",
      ] },
    ],
    examples: [
      { title: "Guide on, then off", body: "A player traces the rifle-style pattern on Normal with the guide on and scores 78. With the guide off the first ten bullets are fine but the left-then-right sway drifts, giving 52. The chart shows the misses start at bullet 12, which is where to focus next." },
      { title: "Reading the chart", body: "Green bars are bullets inside the circle and red bars are outside. A run of red bars that grows steadily usually means you started the pull too late; alternating red and green near the end usually means the sideways sway is out of time." },
    ],
    faq: [
      { q: "How is this different from the recoil control trainer?", a: "The recoil trainer hides the pattern and makes you react to the drift. This trainer shows the path to follow, so you learn its shape first and then reproduce it from memory." },
      { q: "Are these the real CS2 spray patterns?", a: "No. They are illustrative training patterns drawn by CS2Police from a formula. We do not claim they match any weapon, because we found no per-bullet spray data with a clear licence and origin." },
      { q: "Why does Hard mode not randomise the path?", a: "Tracing is about memorising one shape. Hard makes the pattern larger and faster and the circle smaller, but keeps the path identical on every run." },
      { q: "Can I use it with a trackpad?", a: "Yes. Hold the click and drag. Raise the drill sensitivity if the path is too long for your trackpad." },
      { q: "Does it interact with Counter-Strike 2?", a: "No. It runs only in this browser tab, sends no input anywhere and contains no macro or automation." },
    ],
    sources: [POINTER_LOCK, POINTER, CANVAS],
    dataDeps: [NONE],
    updated: U,
    related: ["cs2-recoil-control-trainer", "cs2-aim-trainer", "aim-accuracy-tracker", "reaction-time-test"],
    status: "live",
    tests: ["tests/unit/training/recoil.test.ts", "tests/unit/training/kinds.test.ts"],
  },
  {
    slug: "cs2-smoke-lineup-trainer",
    department: "map-academy",
    name: "Smoke Lineup Trainer",
    title: "CS2 Smoke Lineup Trainer: Study & Quiz Real Lineups",
    description: `Study ${count("smoke")} community CS2 smoke lineups from an MIT-licensed dataset, see where each is thrown from and lands, then quiz yourself map by map.`,
    h1: "CS2 smoke lineup trainer",
    category: "gameplay",
    blurb: "Study real community smoke lineups, then name them from where they land.",
    keywords: ["cs2 smoke lineups", "smoke lineup trainer", "cs2 smokes practice", "learn smoke lineups", "smoke lineup quiz"],
    summary: `Pick a map to browse its smoke lineups one by one: where to stand, what to aim at, whether it is a jump throw and where the smoke lands, drawn on a top-down plot. When they feel familiar, switch to the quiz and name each lineup from its throw. The ${count("smoke")} smokes across ${maps("smoke")} maps come from the MIT-licensed CS2-annotations project.`,
    howTo: [
      "Choose a map. The number next to each map is how many smoke lineups the dataset has for it.",
      "In Study mode, step through the lineups with Previous and Next, or select a dot on the plot.",
      "Read the standing and aiming notes and check the plot: blue is where you stand, yellow is where the smoke lands.",
      "Switch to Quiz, choose 5, 10 or 15 questions and name each throw from four options (keys 1 to 4 work).",
      "Practise the same lineups in-game with the author’s Steam Workshop map guides.",
    ],
    sections: [
      { heading: "Where the lineups come from (methodology)", body: [
        `Every lineup is taken from a snapshot of ReneRebsdorf/CS2-annotations, an open-source collection of utility lineups published under the MIT licence, taken on ${LINEUP_SOURCE.snapshotDate}. The authors record each lineup in the game with its annotation tools: they throw the grenade, then save three linked points, namely where to stand, where to aim and where the grenade ended up. We keep only lineups that have all three points and a grenade type, and we keep the title and notes exactly as written, reduced to plain text.`,
        "For each lineup you see the standing position and the landing position as Source 2 world coordinates, the view angle the author aimed at (pitch and yaw in degrees), the jump-throw flag, the size of the target circle when the author set one, and the horizontal distance of the throw. The snapshot is imported by a script in our repository, so the numbers are never typed by hand.",
      ] },
      { heading: "How to read the plot", body: [
        "The plot is a top-down scatter of the dataset’s own x and y coordinates, scaled to fit every lineup on that map. North is up. It is not a map image: we do not use Valve’s radar art, so walls and buildings are not drawn. Use the plot for the direction and length of the throw and to see which lineups land near each other, and use the written notes for the exact spot to stand and aim.",
        "Small grey dots are the landing spots of the other smokes on the same map. The selected lineup is drawn from a blue dot (stand) to a yellow circle (lands), with the circle sized to the author’s target radius.",
      ] },
      { heading: "How the quiz is scored", body: [
        "Each question draws one lineup and offers four names: the right one and three others from the same map, never repeating a name. A lineup is asked once per quiz. Your score is the number answered correctly, and finished quizzes are saved to your training history so they count towards streaks and achievements.",
      ] },
    ],
    examples: [
      { title: "Reading one lineup", body: "Mirage, Window Smoke: the aim note says “Strafe right, then jump throw”, and the jump-throw flag is set. The plot shows one of the longest throws on the map, roughly 2,650 units, ending in an 80-unit target circle." },
      { title: "Using the quiz", body: "On a ten-question quiz you see only the throw on the plot. Once you remember that the Window smoke is the very long throw across Mirage, you can answer from its shape and length alone. Wrong answers show the lineup’s notes so you learn it." },
    ],
    faq: [
      { q: "Are these lineups made up?", a: "No. They come from the MIT-licensed CS2-annotations project, where contributors record each lineup in the game. We show their titles and notes and the coordinates they saved." },
      { q: "Why is there no map image or screenshot?", a: "We do not use Valve radar art or game screenshots. The plot is drawn only from the dataset’s coordinates, and the notes tell you where to stand and aim." },
      { q: "How do I practise these in the game?", a: "The authors publish the same lineups as in-game map guides on the Steam Workshop. Subscribe there and load the map guide in a practice match." },
      { q: "A lineup does not work any more. Why?", a: "Maps change with updates and the snapshot is dated. If a lineup no longer works, it may need updating upstream; we refresh the snapshot from the source repository rather than editing lineups ourselves." },
      { q: "Is my quiz score saved?", a: "Yes, in this browser, and in your account if you are signed in. It counts towards Training Academy streaks and achievements." },
    ],
    sources: [ANN, ANN_CMDS, WORKSHOP],
    dataDeps: [NONE, DATA],
    updated: U,
    related: ["cs2-flashbang-lineup-trainer", "cs2-grenade-lineup-finder", "cs2-callout-trainer", "cs2-map-callouts"],
    status: "live",
    tests: ["tests/unit/training/lineups.test.ts"],
  },
  {
    slug: "cs2-flashbang-lineup-trainer",
    department: "map-academy",
    name: "Flashbang Lineup Trainer",
    title: "CS2 Flashbang Lineup Trainer: Learn Pop Flashes",
    description: `Learn ${count("flash")} community CS2 flashbang lineups from an MIT-licensed dataset: where to stand, where to aim and where they pop, with a quiz per map.`,
    h1: "CS2 flashbang lineup trainer",
    category: "gameplay",
    blurb: "Learn real community flashbang lineups and quiz yourself map by map.",
    keywords: ["cs2 flash lineups", "flashbang lineups", "pop flash cs2", "flash lineup trainer", "cs2 flashes practice"],
    summary: `Browse the flashbang lineups for a map, with the standing spot, the aim note and where the flash pops drawn on a top-down plot, then test yourself in a short quiz. The ${count("flash")} flashes come from the MIT-licensed CS2-annotations project. Maps with fewer than four flashes in the dataset are left out of this trainer, because a four-option quiz needs four.`,
    howTo: [
      "Choose a map. Only maps with at least four flashbang lineups in the dataset are listed.",
      "In Study mode, step through the flashes and read the standing and aiming notes.",
      "Check the plot: blue is where you stand, yellow is where the flash detonates according to the author’s recording.",
      "Switch to Quiz and name each flash from its throw, using clicks or the keys 1 to 4.",
      "Try the lineups in-game with the author’s Steam Workshop map guides.",
    ],
    sections: [
      { heading: "Source and method", body: [
        `The flashbangs are part of the same snapshot of ReneRebsdorf/CS2-annotations (MIT licence, taken ${LINEUP_SOURCE.snapshotDate}) that powers the smoke trainer. Each lineup was recorded in the game by a contributor, who threw the flash and saved where they stood, where they aimed and where it went off. We import only complete lineups and keep the authors’ titles and notes as plain text.`,
        "For flashbangs the destination is usually in the air, so the landing height (z) is often well above the floor. That is expected: a pop flash is meant to burst over a wall or a corner before an enemy can turn away. The jump-throw flag and the aim note are the parts to read most carefully, because flashes are often timed with a run or a jump.",
      ] },
      { heading: "Reading the plot", body: [
        "The plot uses only the dataset’s top-down x and y coordinates, scaled to the map’s lineups, with north up. It is not a map image and draws no walls. The yellow circle marks where the flash detonated in the author’s recording, sized to the target circle the author set. Other dots show nearby lineups on the same map so you can see which flashes cover the same area.",
        "A flash that the plot shows travelling a short distance over a wall is typically a pop flash for a teammate entering a site; longer throws usually support a push from a distance. The notes say which, when the author wrote one.",
      ] },
      { heading: "Quiz scoring and limits", body: [
        "Each question offers four names from the same map. Because some maps have only a handful of flashes in the dataset, quizzes on those maps are short: a ten-question quiz on a map with five flashes asks five. Results are saved to your training history like any other drill.",
      ] },
    ],
    examples: [
      { title: "A pop flash over a wall", body: "Ancient, Flash A site (pop): the standing note says “Wedge into corner”, the aim note says “Aim at the chipped block”, and there is no jump-throw flag. The plot shows a short throw of roughly 620 units, typical of a pop flash." },
      { title: "A short quiz", body: "Nuke has five flashes in the snapshot, so a ten-question quiz asks five. Getting four of five right records a score of 4 out of 5 in your history." },
    ],
    faq: [
      { q: "Why are some maps missing?", a: "A map appears only if the dataset has at least four flashbang lineups for it, so every quiz question can offer four different names." },
      { q: "Where do the flashbang lineups come from?", a: "From the MIT-licensed CS2-annotations project. Contributors record each lineup in the game, and we show their titles, notes and coordinates unchanged." },
      { q: "Why is the landing point high above the ground?", a: "Flashbangs go off in the air. The recorded destination is where the flash detonated, which for a pop flash is often above a wall or doorway." },
      { q: "Can I see these in the game?", a: "Yes. The authors publish them as Steam Workshop map guides that you can load in a practice match." },
    ],
    sources: [ANN, ANN_CMDS, WORKSHOP],
    dataDeps: [NONE, DATA],
    updated: U,
    related: ["cs2-smoke-lineup-trainer", "cs2-grenade-lineup-finder", "cs2-callout-trainer", "cs2-map-callouts"],
    status: "live",
    tests: ["tests/unit/training/lineups.test.ts"],
  },
  {
    slug: "cs2-grenade-lineup-finder",
    department: "map-academy",
    name: "Grenade Lineup Finder",
    title: "CS2 Grenade Lineup Finder: Smokes, Flashes & Mollies",
    description: `Search ${count()} community CS2 grenade lineups by map, grenade type, jump throw and keyword. See where to stand, where to aim and where each one lands.`,
    h1: "Interactive CS2 grenade lineup finder",
    category: "gameplay",
    blurb: "Filter real smoke, flash, molotov and HE lineups by map and keyword.",
    keywords: ["cs2 lineups", "cs2 grenade lineups", "cs2 nade lineups", "molotov lineups cs2", "cs2 utility lineups"],
    summary: `Filter ${count()} smoke, flashbang, molotov and HE grenade lineups across ${maps()} maps by map, grenade type, jump throw and keyword, then select one to see where to stand, where to aim and where it lands on a top-down plot. Every lineup comes from the MIT-licensed CS2-annotations project, recorded in the game by its contributors.`,
    howTo: [
      "Choose a map, or All maps, and optionally a grenade type.",
      "Narrow the list with the throw filter and a keyword such as a callout name.",
      "Select a lineup in the list, or a dot on the plot, to see its details.",
      "Read the standing and aiming notes, the view angle and the jump-throw flag.",
      "Open the smoke or flashbang trainer to quiz yourself on the same lineups.",
    ],
    sections: [
      { heading: "What is in the dataset (methodology)", body: [
        `The finder searches a dated snapshot (${LINEUP_SOURCE.snapshotDate}) of ReneRebsdorf/CS2-annotations, an MIT-licensed collection of utility lineups for Counter-Strike 2. Contributors record each lineup in the game by throwing it and saving three linked points: where to stand, where to aim and where the grenade ended. Our import script keeps every lineup that has all three points and a grenade type: ${count("smoke")} smokes, ${count("flash")} flashbangs, ${count("molotov")} molotovs or incendiaries and ${count("he")} HE grenades.`,
        "Molotovs and incendiary grenades are grouped together because they are thrown the same way and the dataset uses both labels. Titles and notes are the authors’ own words, reduced to plain text. Coordinates are Source 2 world units as recorded by the game, and view angles are in degrees.",
      ] },
      { heading: "How search works", body: [
        "The keyword box matches every word you type against the lineup’s title and both notes, ignoring case and punctuation, so “ct smoke” finds lineups whose text contains both words. Results are sorted alphabetically. The throw filter uses the dataset’s jump-throw flag; lineups without it may still need a running or step throw, which the aim note usually says.",
        "The plot shows the matching lineups for the selected lineup’s map, drawn from their x and y coordinates with north up. No map image is used, so the plot shows direction and distance rather than walls and buildings.",
      ] },
      { heading: "Limits", body: [
        "The snapshot is a community collection, not an exhaustive list, and some maps have many more lineups than others. Maps change with game updates, so an old lineup can stop working; we refresh the snapshot from the source rather than editing lineups by hand. The finder does not connect to the game and shows no copyrighted game images.",
      ] },
    ],
    examples: [
      { title: "Finding a smoke by callout", body: "Choose Inferno and Smoke, then type “coffin”. The list narrows to the lineups whose title or notes mention coffins, and selecting one draws its throw on the plot." },
      { title: "Jump throws only", body: "Set the throw filter to Jump throws only to practise the lineups that need a jump throw, which are the most sensitive to timing and to your jump-throw technique." },
    ],
    faq: [
      { q: "How many lineups are there?", a: `The current snapshot has ${count()} lineups across ${maps()} maps: ${count("smoke")} smokes, ${count("flash")} flashbangs, ${count("molotov")} molotovs or incendiaries and ${count("he")} HE grenades.` },
      { q: "Who made these lineups?", a: "The contributors to the CS2-annotations project, which is published under the MIT licence. Each lineup links back to the project." },
      { q: "Can I add a lineup?", a: "Lineups are contributed to the upstream CS2-annotations project, which accepts pull requests. We import new snapshots from there." },
      { q: "Why does the plot have no map?", a: "We do not use Valve radar images. The plot is drawn only from the coordinates in the dataset." },
      { q: "Is Cache included?", a: "Not yet. The dataset currently has no Cache lineups, so Cache is not listed rather than shown with invented lineups." },
    ],
    sources: [ANN, ANN_CMDS, WORKSHOP],
    dataDeps: [NONE, DATA],
    updated: U,
    related: ["cs2-smoke-lineup-trainer", "cs2-flashbang-lineup-trainer", "cs2-map-callouts", "cs2-callout-trainer"],
    status: "live",
    tests: ["tests/unit/training/lineups.test.ts"],
  },
];
