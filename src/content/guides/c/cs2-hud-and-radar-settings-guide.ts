import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-hud-and-radar-settings-guide",
  title: "CS2 HUD and Radar Settings: Scale, Colour, Zoom",
  description: "Set up the CS2 HUD and radar: HUD scale and colour, radar size, zoom, centring and rotation, team ID options and the console commands with their real ranges.",
  category: "settings",
  summary: "Most HUD and radar options are under Settings > Game. HUD Scale runs from 0.9 to 1.1, HUD colour has thirteen choices, and the radar has separate settings for its size on screen, its zoom, whether it stays centred on you and whether it rotates. A zoomed-out, fixed-orientation radar is easiest to read for callouts; a larger zoom shows nearby detail.",
  body: `## HUD basics

| Menu option | Console variable | Range or values |
|---|---|---|
| HUD Scale | \`hud_scaling\` | 0.9 to 1.1 (default 1) |
| HUD Color | \`cl_hud_color\` | 0 to 12 |
| Show Team ID Through Walls | \`cl_teamid_overhead_mode\` | Off, location, location and equipment, location and name |
| Teammate colours | \`cl_teammate_colors_show\` | On or off |

**HUD colour** choices, by value: 0 Team Color, 1 White, 2 Bright White, 3 Light Blue, 4 Blue, 5 Purple, 6 Red, 7 Orange, 8 Yellow, 9 Green, 10 Aqua, 11 Pink, 12 Teammate Color. Team Color follows your side; Teammate Color uses your personal teammate colour, which helps your team identify you in voice.

**HUD scale** is narrow on purpose: the current build allows only 0.9 to 1.1. On very high resolutions the HUD can look small; on 1280×960 stretched it can feel crowded. Pick what you can read at a glance without the money and health displays covering play space.

Two related options sit in the Video section rather than Game: **HUD Edge Positions** (the safe zone, \`safezonex\` from 0 to 1 and \`safezoney\` from 0.8 to 1) pulls the HUD in from the screen edges, which is useful on ultrawide monitors or TVs that cut off the edges.

## Radar settings

The radar has two kinds of size setting that are easy to mix up: how big the radar panel is on screen, and how far it is zoomed in.

| Menu option | Console variable | Range | What it does |
|---|---|---|---|
| Radar Hud Size | \`cl_hud_radar_scale\` | 0.8 to 1.3 | Size of the radar panel on screen |
| Radar Map Zoom | \`cl_radar_scale\` | 0.25 to 1 | Lower shows more of the map |
| Radar Map Alternate Zoom | \`cl_radar_scale_alternate\` | 0.25 to 1 | The zoom used when you toggle the radar scale key |
| Radar Centers The Player | \`cl_radar_always_centered\` | yes/no | No uses a best-fit view instead of following you |
| Radar Is Rotating | \`cl_radar_rotate\` | yes/no | No keeps a fixed orientation |
| Radar Is Zooming Dynamically | \`cl_radar_scale_dynamic\` | yes/no | Yes rescales to fit everything detected |
| Toggle Square Shape With Scoreboard | \`cl_radar_square_with_scoreboard\` | yes/no | Shows the whole map while the scoreboard is open |
| Background opacity | \`cl_hud_radar_background_alpha\` | 0 to 1 | How dark the area behind the map is |

### A setup that helps with callouts

1. Set the map zoom to around 0.4 so you see most of the map.
2. Set **Radar Centers The Player** to No, so the radar shows a best-fit view instead of sliding around with you.
3. Set **Radar Is Rotating** to No, so the map always faces the same way and callout positions stay where you learned them.
4. Bind **Toggle radar scale** (\`toggleradarscale\` in the Keyboard / Mouse settings) to switch to the alternate zoom when you want to see nearby detail.

The square radar shown with the scoreboard gives you the full map regardless of your zoom, which is the quickest way to check positions mid-round.

Our [radar settings builder](/cs2-radar-settings) previews these options on a schematic and writes the commands.

## Show Team ID Through Walls

This puts a marker over teammates you cannot see. The modes add location, equipment or name to the marker. If the HUD feels busy, the location-only mode is enough to know where your team is.

## Things the HUD cannot do any more

CS:GO commands such as \`cl_hud_playercount_pos\`, \`cl_hud_bomb_under_radar\` and \`cl_hud_healthammo_style\` are not in the current CS2 build. Old configs that set them print an unknown command message and change nothing.

## Keep it

Menu settings are saved with your account. If you also want them in a file you control, add the lines to an [autoexec](/guides/how-to-create-a-cs2-autoexec).
`,
  faq: [
    { q: "What is the best radar zoom in CS2?", a: "There is no single best value. Around 0.4 shows most of a map, which suits callouts; higher values show nearby detail. Bind Toggle radar scale to switch between two zooms." },
    { q: "Can I make the CS2 HUD smaller than 0.9?", a: "No. The current build limits hud_scaling to between 0.9 and 1.1." },
    { q: "How do I stop the radar rotating?", a: "Turn off the rotate option in Settings > Game, or set cl_radar_rotate to 0 in the console." },
  ],
  sources: [S.convars, S.settingsGame, S.english, S.settingsKbMouse],
  relatedTools: ["cs2-radar-settings", "cs2-autoexec-generator", "cs2-map-callouts"],
  relatedGuides: ["cs2-map-callouts-how-to-learn-them", "cs2-viewmodel-settings-guide", "how-to-create-a-cs2-autoexec"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
