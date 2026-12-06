import { define, NOTES } from "./types";

export const hudRadarCommands = define("hud-radar", [
  {
    name: "cl_radar_scale",
    type: "cvar",
    def: "0.7",
    values: "0.25 to 1.0",
    summary: "cl_radar_scale sets how zoomed in the radar map is, from 0.25 (whole map visible) to 1.0 (closest); the default is 0.7.",
    details: [
      "The radar is your main source of information about teammates and spotted enemies, and this variable decides how much of the map fits inside it. Lower numbers zoom out. At the default of 0.7 you see only the area around you on most maps; somewhere between 0.3 and 0.45 usually shows the whole of a standard defuse map, which lets you read rotations at a glance.",
      "Zooming out makes every icon and corridor smaller, so the best value depends on your screen and on how big you draw the radar itself with cl_hud_radar_scale. Many players zoom the map out and enlarge the radar panel to compensate. If you want two zoom levels, set the second one with cl_radar_scale_alternate and switch between them using the toggleradarscale command. The game clamps the value to the range 0.25 to 1.0.",
    ],
    examples: [
      ["cl_radar_scale 0.4", "Zoomed out far enough to see most of a defuse map."],
      ["cl_radar_scale 0.7", "Default zoom."],
    ],
    related: ["cl_radar_scale_alternate", "toggleradarscale", "cl_radar_always_centered", "cl_hud_radar_scale"],
  },
  {
    name: "cl_radar_scale_alternate",
    type: "cvar",
    def: "1",
    values: "0.25 to 1.0",
    summary: "cl_radar_scale_alternate stores a second radar zoom level that you switch to with toggleradarscale; the default is 1.",
    details: [
      "Valve added the Radar Map Alternate Zoom setting on 25 April 2024 together with a Toggle Radar Zoom key binding. The idea, in Valve's own words, is to help when you have trouble navigating through smoke: keep your normal radar zoomed out for information, and flip to a close-up when you need to see exactly where walls and doorways are around you.",
      "This variable holds the second zoom level and uses the same 0.25 to 1.0 range as cl_radar_scale. On its own it does nothing; it only matters once you bind a key to toggleradarscale. The default of 1 is the closest zoom the radar supports, which suits the walk-through-smoke use. You can equally reverse the roles, playing zoomed in and using the alternate for a full-map overview when you are dead or holding a quiet position.",
    ],
    examples: [
      ["cl_radar_scale 0.4; cl_radar_scale_alternate 1", "Overview by default, close-up on demand."],
      ["bind n toggleradarscale", "Give the switch between the two zoom levels a key."],
    ],
    related: ["cl_radar_scale", "toggleradarscale", "cl_radar_always_centered", "bind"],
    src: [NOTES.switchHands, NOTES.grenadeReticle],
  },
  {
    name: "toggleradarscale",
    type: "command",
    summary: "toggleradarscale switches the radar between your normal zoom (cl_radar_scale) and your alternate zoom (cl_radar_scale_alternate).",
    details: [
      "This is the command behind the Toggle Radar Zoom key binding that arrived in the 25 April 2024 update. Each press swaps the radar between the two stored zoom levels. It takes no arguments and has no key assigned by default, so you need to bind it yourself in the keyboard settings or with the bind command.",
      "Set both zoom values first, otherwise the toggle will appear to do very little. A practical pairing is a zoomed-out primary value for reading the whole map and an alternate of 1 for moving through smoke, where a close view of nearby walls is more useful than distant teammates. The toggle is instant and can be pressed mid-fight, so choose a key you can reach without leaving your movement keys.",
    ],
    examples: [
      ["bind n toggleradarscale", "Press N to flip between the two radar zoom levels."],
      ["toggleradarscale", "Run it once from the console to test your two values."],
    ],
    related: ["cl_radar_scale", "cl_radar_scale_alternate", "bind", "cl_radar_always_centered"],
    src: [NOTES.switchHands],
  },
  {
    name: "cl_radar_always_centered",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_radar_always_centered keeps you in the middle of the radar when set to 1 (default); set it to 0 so the radar uses its full area near map edges.",
    details: [
      "With centring on, your own position is always the midpoint of the radar. That is easy to read, but when you stand near the boundary of a map, half of the radar is showing empty space beyond the playable area.",
      "Setting the value to 0 lets the map slide inside the radar so that, in the words of the game's own description, the radar is maximally used. Near an edge your icon moves off-centre and the freed space shows more of the actual map. This is the usual recommendation for a zoomed-out radar, because it increases how much of the map you can see without shrinking it further. The cost is that your icon is no longer in a fixed place, which takes a little getting used to. It combines well with a low cl_radar_scale.",
    ],
    examples: [
      ["cl_radar_always_centered 0", "Let the map shift so no radar space is wasted at map edges."],
      ["cl_radar_always_centered 1", "Default: you are always the centre of the radar."],
    ],
    related: ["cl_radar_scale", "cl_radar_rotate", "cl_hud_radar_scale", "cl_radar_icon_scale_min"],
  },
  {
    name: "cl_radar_rotate",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_radar_rotate makes the radar turn with your view when set to 1 (default); set it to 0 for a fixed, north-up radar.",
    details: [
      "By default the radar rotates as you turn, so whatever is in front of you is always at the top. This makes it quick to relate the radar to what you see: an enemy icon to the upper left is ahead and to your left.",
      "With rotation off the map stays in one orientation, like the overview image, and only your direction indicator turns. A fixed radar is easier to use for callouts and for understanding the map as a whole, because locations are always in the same place on the radar. It is harder to use for instant directional reads in a fight. Most players stay on the rotating default; players who study overviews a lot, or who also keep the radar zoomed out and not centred, sometimes prefer the fixed version. Try both on a map you know well before deciding.",
    ],
    examples: [
      ["cl_radar_rotate 0", "Fixed radar that does not turn with your view."],
      ["cl_radar_rotate 1", "Default rotating radar."],
    ],
    related: ["cl_radar_always_centered", "cl_radar_scale", "cl_radar_square_with_scoreboard", "cl_hud_radar_scale"],
  },
  {
    name: "cl_radar_icon_scale_min",
    type: "cvar",
    def: "0.6",
    values: "0.4 to 1.25",
    summary: "cl_radar_icon_scale_min sets the smallest size player icons may shrink to on the radar, from 0.4 to 1.25; the default is 0.6.",
    details: [
      "When you zoom the radar out, the icons for players and the bomb would normally shrink along with the map. This variable sets a floor: icons are never drawn smaller than this scale, whatever the zoom level.",
      "Raise it if you run a heavily zoomed-out radar and find the dots hard to pick out in your peripheral vision. Lower it if icons overlap and hide each other when several teammates stand together, for example on a bombsite after a plant. The useful range is narrow, and the game enforces limits of 0.4 and 1.25. Because it is a minimum and not a fixed size, you will mostly notice it at low values of cl_radar_scale; at close zoom levels the icons may already be larger than the floor you set.",
    ],
    examples: [
      ["cl_radar_icon_scale_min 1", "Large icons that stay readable on a zoomed-out radar."],
      ["cl_radar_icon_scale_min 0.4", "Smallest allowed icons, to reduce overlap."],
    ],
    related: ["cl_radar_scale", "cl_hud_radar_scale", "cl_radar_always_centered", "cl_teammate_colors_show"],
  },
  {
    name: "cl_radar_square_with_scoreboard",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_radar_square_with_scoreboard switches the radar to a larger square view while the scoreboard is open; it is on by default.",
    details: [
      "The normal radar is round. With this setting enabled, holding the scoreboard key swaps it for a square radar for as long as the scoreboard is shown. It is a quick way to get a bigger picture of the map without changing your everyday radar settings.",
      "Turn it off if you find the sudden change of shape distracting when you only wanted to check the score or money. If you would rather have the square shape all the time, there is a separate variable, cl_radar_square_always, which is off by default. The two are independent: you can have a round radar that becomes square with the scoreboard, a permanently square radar, or a permanently round one.",
    ],
    examples: [
      ["cl_radar_square_with_scoreboard 0", "Keep the radar round even with the scoreboard open."],
      ["cl_radar_square_with_scoreboard 1", "Default: square radar while the scoreboard is held."],
    ],
    related: ["cl_radar_scale", "cl_radar_rotate", "cl_radar_always_centered", "cl_hud_radar_scale"],
  },
  {
    name: "cl_hud_radar_scale",
    type: "cvar",
    def: "1",
    values: "0.8 to 1.3",
    summary: "cl_hud_radar_scale changes the size of the radar panel on your HUD, from 0.8 to 1.3; the default is 1.",
    details: [
      "Do not confuse this with cl_radar_scale. That variable zooms the map inside the radar; this one changes how big the radar element itself is on screen. Raising it to 1.3 gives you a physically larger radar in the corner, lowering it to 0.8 shrinks it.",
      "The two settings are best chosen as a pair. A large panel with a zoomed-out map shows the whole level at a readable size, which is the most common competitive setup. A small panel suits players who rely mostly on sound and communication and want less of the screen covered. Overall HUD size is controlled separately by hud_scaling, so if the radar looks wrong after changing that, revisit this value too.",
    ],
    examples: [
      ["cl_hud_radar_scale 1.3", "Largest radar panel the game allows."],
      ["cl_hud_radar_scale 1.15; cl_radar_scale 0.4", "Bigger panel plus zoomed-out map for a readable full-map radar."],
    ],
    related: ["cl_radar_scale", "hud_scaling", "cl_radar_always_centered", "cl_radar_icon_scale_min"],
  },
  {
    name: "cl_hud_color",
    type: "cvar",
    def: "0",
    values: "0 team colour, 1 white, 2 bright white, 3 light blue, 4 blue, 5 purple, 6 red, 7 orange, 8 yellow, 9 green, 10 aqua, 11 pink, 12 teammate colour",
    summary: "cl_hud_color sets the colour of your HUD from a list of thirteen presets; the default 0 follows your team colour.",
    details: [
      "The HUD colour applies to health, armour, ammunition and other on-screen elements. With the default of 0 it follows your team. Values 1 to 11 are fixed colours, and 12 uses your assigned teammate colour, the one shown next to your name in competitive modes.",
      "The buy menu follows the same setting, something Valve noted in the June 2023 release notes. Choosing a colour is mostly taste, but there is a practical angle: a HUD colour that differs clearly from your crosshair colour keeps the two from blending when you glance at your ammunition during a fight. Bright white and yellow are the easiest to read at a glance; darker blues and purples are less intrusive but harder to see against dark parts of a map.",
    ],
    examples: [
      ["cl_hud_color 2", "Bright white HUD."],
      ["cl_hud_color 12", "HUD in your own teammate colour."],
    ],
    related: ["hud_scaling", "cl_teammate_colors_show", "cl_hud_radar_scale", "cl_showloadout"],
    src: [NOTES.hudColor],
  },
  {
    name: "hud_scaling",
    type: "cvar",
    def: "1",
    values: "0.9 to 1.1",
    summary: "hud_scaling resizes the whole HUD, from 0.9 to 1.1 in the current build; the default is 1.",
    details: [
      "This variable scales HUD elements as a group. In the live build it is clamped to a narrow band between 0.9 and 1.1, which is very different from CS:GO, where much smaller values were possible. Old configs that set something like 0.8 are pulled up to the lower limit.",
      "Valve also chose not to import this setting from CS:GO: the September 2023 notes state that hud_scaling is no longer carried over and was reset to 1.0 for everyone. So if you remember having a small HUD in the previous game, you need to set it again here, within the new limits. Use the lower end to recover screen space on small monitors and the upper end if you play at a high resolution and find the numbers hard to read. For overscan problems on televisions, use the safe zone variables instead.",
    ],
    examples: [
      ["hud_scaling 0.9", "Smallest HUD the current build allows."],
      ["hud_scaling 1.1", "Largest HUD, for high-resolution displays."],
    ],
    related: ["safezonex", "safezoney", "cl_hud_radar_scale", "cl_hud_color"],
    src: [NOTES.hudScaling],
  },
  {
    name: "safezonex",
    type: "cvar",
    def: "1",
    values: "0 to 1",
    summary: "safezonex sets how much of the screen width the HUD may use; 1 (default) is the full width and lower values pull the HUD in from the left and right edges.",
    details: [
      "The setting exists for screens that cut off the edges of the picture, but its popular use is on ultrawide and very large monitors. With a value of 1 the radar, health and ammunition sit in the far corners, a long way from the crosshair. Reducing the horizontal safe zone moves those elements towards the centre so you can read them without moving your eyes as far.",
      "The value is a fraction of the screen width. The game states one restriction: the result cannot be narrower than the screen height, so on a 16:9 display values below roughly 0.56 have no further effect. On a 4:3 resolution there is very little room to move. This variable only moves HUD elements. It does not change the rendered image or your field of view. The vertical equivalent is safezoney.",
    ],
    examples: [
      ["safezonex 0.85", "Bring the left and right HUD elements slightly towards the centre."],
      ["safezonex 1", "Default: HUD uses the full width of the screen."],
    ],
    related: ["safezoney", "hud_scaling", "cl_hud_radar_scale", "cl_hud_color"],
  },
  {
    name: "safezoney",
    type: "cvar",
    def: "1",
    values: "0.8 to 1",
    summary: "safezoney sets how much of the screen height the HUD may use, from 0.8 to 1; the default of 1 uses the full height.",
    details: [
      "This is the vertical partner of safezonex. Lowering it pulls the top and bottom HUD rows away from the edges of the screen: the radar and the score bar move down, and the health and ammunition row moves up.",
      "The allowed range is much tighter than the horizontal one. The game accepts values between 0.8 and 1, so the most you can do is bring each edge in by a tenth of the screen height. It is mainly useful on displays with rounded corners or overscan, or if a monitor stand or bezel hides the lowest pixels. If your goal is simply a smaller HUD, hud_scaling is the right tool. The safe zones move elements and leave their size alone.",
    ],
    examples: [
      ["safezoney 0.9", "Move the top and bottom HUD rows slightly inwards."],
      ["safezonex 0.85; safezoney 0.95", "A compact HUD layout for a large monitor."],
    ],
    related: ["safezonex", "hud_scaling", "cl_hud_radar_scale", "cl_showloadout"],
  },
  {
    name: "cl_showloadout",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_showloadout keeps your weapon and grenade list visible on the HUD when set to 1 (default); 0 hides it until you switch weapons.",
    details: [
      "The loadout panel is the list of the weapons and grenades you are carrying, shown at the lower right. With the default setting it is always on screen. With the value at 0 it stays hidden and appears briefly when you change weapon.",
      "Keeping it visible is the safer choice for most players, because it tells you at a glance which grenades you still have. Hiding it removes one more thing from the edge of the screen, which some players like for a cleaner view or when recording. The default key bindings file also assigns a key (I) to a toggle command for the same panel, so you can flip it during a match without opening the console.",
    ],
    examples: [
      ["cl_showloadout 0", "Hide the loadout list except when switching weapons."],
      ["cl_showloadout 1", "Always show which weapons and grenades you carry."],
    ],
    related: ["cl_hud_color", "hud_scaling", "slot1", "lastinv"],
  },
  {
    name: "cl_teamid_overhead_mode",
    type: "cvar",
    def: "3",
    values: "0 off, 1 pips, 2 pips and name, 3 pips, name and equipment",
    summary: "cl_teamid_overhead_mode controls the markers shown above teammates: 0 is off, 1 pips only, 2 adds names and 3 (default) adds equipment.",
    details: [
      "Teammates are marked with a small indicator above their heads that you can see through walls, so you always know where your team is. This variable sets how much information that marker carries. The default of 3 is the most detailed: the pip, the player's name and icons for what they are carrying.",
      "More detail helps with planning, for example seeing who holds the bomb or a defuse kit, but it also puts more clutter on the screen, especially when several teammates are stacked in the same direction as the enemy. Dropping to 1 leaves only the pips. A related variable, cl_teamid_overhead_fade_near_crosshair, fades the markers when they are close to your crosshair so they do not hide a target. Setting the mode to 0 removes the markers and is rarely a good idea in a team game.",
    ],
    examples: [
      ["cl_teamid_overhead_mode 1", "Only the small pips above teammates."],
      ["cl_teamid_overhead_mode 3", "Default: pips, names and equipment icons."],
    ],
    related: ["cl_teammate_colors_show", "cl_hud_color", "cl_radar_icon_scale_min", "cl_showloadout"],
    src: [NOTES.teamId],
  },
  {
    name: "cl_teammate_colors_show",
    type: "cvar",
    def: "1",
    values: "0 off, 1 colours, 2 colours and letters",
    summary: "cl_teammate_colors_show gives each teammate a distinct colour on the radar and scoreboard in competitive modes: 1 shows colours and 2 adds letters.",
    details: [
      "In competitive game modes every player on a team is assigned one of five colours. With this setting on, those colours are used for teammates on the radar, the scoreboard and other team displays, which makes calls like 'blue is pushing' possible and lets you track one specific teammate across the map.",
      "A value of 2 adds a letter to each colour. That option exists for players who cannot easily tell the colours apart, and it is the better choice if you have any form of colour vision deficiency or play on a display with poor colour separation. A value of 0 draws all teammates in the same team colour. Your own preferred colour is requested with the cl_color variable, although the game can only honour it if nobody else on your team has already taken that colour.",
    ],
    examples: [
      ["cl_teammate_colors_show 2", "Colours plus letters, for easier identification."],
      ["cl_teammate_colors_show 0", "All teammates in a single team colour."],
    ],
    related: ["cl_teamid_overhead_mode", "cl_hud_color", "cl_radar_icon_scale_min", "cl_radar_scale"],
  },
]);
