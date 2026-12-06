import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-map-callouts-how-to-learn-them",
  title: "CS2 Map Callouts: How to Learn Them Fast and Use Them Well",
  description: "How to learn CS2 map callouts without memorising lists: a step-by-step method, the radar settings that help, and how to make calls your team can use.",
  category: "gameplay",
  summary: "Learn callouts one map at a time, starting with the dozen or so names around the bomb sites and the routes between them, and say them out loud while walking the map. The game shows the official name of the area you are standing in, and community names fill in the rest. A good call is short and has three parts: how many, where, and what they are doing.",
  body: `## Why callouts matter

Counter-Strike is a game of information. A teammate who dies and says "one somewhere on A" has told you almost nothing; one who says "one Jungle, low health, pushing Connector" has told you where to aim, whether to fight and where the player is going next. The difference is vocabulary.

Callouts are that vocabulary. You do not need all of them, and you do not need them perfectly. You need enough shared names that a five-word sentence puts the same picture in everyone's head.

## Two kinds of names

**Built-in place names.** The game divides each map into named areas. Names such as Bombsite A, CT Start, Connector, Jungle, Palace Interior, Top of Mid and Long Doors are in the game's own text, and the HUD shows the name of the area you are currently standing in. These are a reliable base, because every player sees the same ones.

**Community names.** Players have always used shorter and more specific names than the built-in areas: a particular box, a window, a corner. These are not defined anywhere official, they differ between regions and skill levels, and one spot can have two or three names. That is normal. When a teammate uses a name you do not know, ask once and you have learned it.

Our [map callouts](/maps) pages show both kinds on an overview of each map, and note where a name is the game's own and where it is community usage.

## A method that works

Memorising a labelled image rarely sticks, because you learn the picture and not the place. This sequence takes about thirty minutes per map.

### Step 1: learn the skeleton

Every bomb defusal map has the same basic structure. Find these first on the overview:

1. Both spawn areas.
2. Bombsite A and Bombsite B.
3. The middle area, if the map has one.
4. The two or three routes the Terrorists use to reach each site.
5. The routes the Counter-Terrorists use to rotate between sites.

That is around ten names, and it is already enough to say which site is being attacked and from which side.

### Step 2: walk it and say it

Start an empty Practice match on the map (see [how to practice in CS2](/guides/how-to-practice-in-cs2)) with Infinite Warmup on. Walk from the Terrorist spawn to site A along each route, then to site B, and say the name of each area out loud as you enter it. Watch the area name on your HUD change as you move. Then do the same from the Counter-Terrorist side.

Saying the names aloud feels silly and is the part that makes them usable. In a match you have to produce the word under pressure, not recognise it on a picture.

### Step 3: learn each site in detail

Stand in the middle of a bomb site and turn in a circle. For every place an opponent could be, find its name: the positions behind cover on the site, the elevated spots, the entrances. Six to eight names per site is typical. These are the callouts you will use most, because most fights and almost all retakes happen there.

### Step 4: test recall, not recognition

Use the [callout trainer](/cs2-callout-trainer). It shows a position and asks for the name, which is the direction your brain needs to work in during a match. A few minutes a day for a week does more than one long session.

### Step 5: use them in matches

Play the map several times in a row. After each death, say the position of the player who killed you, even if you are playing alone with voice off. When you hear a callout you do not know, look it up afterwards. Within five or six matches the common names stop requiring thought.

## Radar settings that make callouts easier

Your radar is the tool that turns a teammate's call into a place. A few options under **Settings > Game** in the Radar section help, with the descriptions the game gives:

| Setting | What the game says it does | Suggestion while learning |
|---|---|---|
| Radar Centers The Player | Toggles between a radar centred on you and a best fit | Try turning it off so that more of the map is visible |
| Radar Is Rotating | Toggles between a rotating radar and a fixed orientation | Personal preference. A fixed radar matches overview images; a rotating one matches your view |
| Radar Map Zoom | How much of the map is visible on the radar | Zoom out far enough to see both sites |
| Toggle Square Shape With Scoreboard | Shows the whole map as a square while the scoreboard is open | Useful for a quick full-map look |

The matching console variables in the current build include \`cl_radar_always_centered\`, \`cl_radar_rotate\`, \`cl_radar_scale\` and \`cl_hud_radar_scale\`. The [radar settings tool](/cs2-radar-settings) previews them and writes the lines for a config.

## How to make a good call

A callout is only useful if it is short, early and true.

**Structure.** Number, place, action. "Two Long Doors." "One Connector, going B." "Bomb down Top of Mid." If you only know part of it, say that part.

**Timing.** Call when you see it, not after you have died and watched the replay of it. A call two seconds late is often a call for a position the player has left.

**Honesty.** Say what you saw, not what you assume. "I heard one" and "I saw three" lead to different decisions. If you are guessing, say "maybe".

**Damage.** After a fight, add the damage if you know it. "Jungle, hit for 80" tells a teammate that one bullet will do.

## Which maps, and in what order

Learn the map you play most, then the next. For Premier, the pool in Season Five is Ancient, Anubis, Cache, Dust II, Inferno, Mirage and Nuke. Because Premier has selected one of four picked maps at random since September 2026, you will end up on maps that were not your choice. The skeleton from step 1 for all seven, plus full detail on your two or three strongest maps, is a realistic target.

Maps also change. Valve reworks layouts from time to time and community names move with them, so if a callout stops making sense after an update, check a current overview.
`,
  faq: [
    { q: "What is a callout in CS2?", a: "A callout is the agreed name of a position on a map, used to tell teammates where an opponent is. Some names are built into the game and shown on the HUD; many others are community names that developed over years of play." },
    { q: "Does CS2 show callouts in the game?", a: "Yes, partly. The game has its own place names, such as Bombsite A, CT Start, Connector or Top of Mid, and shows the name of the area you are currently in. Community callouts are often more detailed than these built-in areas." },
    { q: "How many callouts do I need to know to play ranked?", a: "Fewer than you might think. Ten to fifteen per map, covering both bomb sites, the middle of the map and the main routes, is enough to make useful calls. Add detail as you play the map more." },
    { q: "Which maps should I learn first?", a: "The ones you will actually play. For Premier that means the Active Duty pool, which in Season Five is Ancient, Anubis, Cache, Dust II, Inferno, Mirage and Nuke. Since Premier now selects one of four picked maps at random, basic knowledge of all seven pays off." },
  ],
  sources: [
    { label: "CS2 English strings: built-in place names and radar setting descriptions (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "CS2 console variable dump, live build: radar variables (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
    { label: "CS2 release notes, 18 March 2026: map guides in matches, official starter guides", url: "https://store.steampowered.com/news/app/730/view/532126482488623360" },
    { label: "CS2 release notes, 8 July 2026: Season Five map pool", url: "https://store.steampowered.com/news/app/730/view/701021228894259245" },
    { label: "CS2 release notes, 22 September 2026: Premier map picks", url: "https://store.steampowered.com/news/app/730/view/674006995886407685" },
  ],
  relatedTools: ["cs2-callout-trainer", "cs2-map-callouts", "cs2-radar-settings", "cs2-practice-config-generator"],
  relatedGuides: ["cs2-utility-basics", "how-to-practice-in-cs2", "cs2-premier-mode-and-cs-rating-explained"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
