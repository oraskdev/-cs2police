import { define, NOTES, SRC } from "./types";

export const demoSpectatingCommands = define("demo-spectating", [
  {
    name: "playdemo",
    type: "command",
    syntax: "playdemo <file> [start=<tick>] [end=<tick>] [timescale=<float>]",
    summary: "playdemo plays a recorded .dem file; optional start, end and timescale options control which part plays and how fast.",
    details: [
      "Give the command the name of a demo file and the game loads and plays it. The file is looked up relative to the game's csgo folder, so a demo saved there can be played by name alone, and one in a subfolder needs the folder in front. The .dem extension can be left off.",
      "The current build documents three options: start and end take tick numbers, and timescale takes a playback speed. Running the command with no arguments prints the details. Starting at a tick is very convenient when you have noted the tick of a suspicious moment and want to open the demo right there.",
      "Matches downloaded through the Your Matches tab can be watched from the menu without typing anything; the command is for demos you recorded yourself, received from someone else or downloaded from a third-party site. Once a demo is playing, open the playback panel with demoui or control it directly with the demo_ commands.",
    ],
    examples: [
      ["playdemo mymatch", "Play mymatch.dem from the csgo folder."],
      ["playdemo replays/match730 start=64000", "Play a demo from a subfolder, starting at tick 64000."],
    ],
    related: ["demoui", "demo_gototick", "demo_timescale", "demo_togglepause", "cl_demo_predict"],
  },
  {
    name: "demoui",
    type: "command",
    summary: "demoui shows or hides the demo playback panel with its timeline, pause and speed controls.",
    details: [
      "During demo playback this command opens a small control panel. It has a timeline you can drag to jump through the match, buttons to pause and resume, and speed controls. Running the command again hides the panel.",
      "The panel is the comfortable way to review a demo, while the console commands are the precise way. Use the timeline to find roughly the right round, then demo_gototick to land on an exact tick and demo_timescale to slow the action down. Many players bind demoui to a key so they can bring the panel up, make a change and dismiss it quickly. The panel also shows the current tick, which is the number to write down when you want to come back to a moment later. It has no function outside demo playback.",
    ],
    examples: [
      ["demoui", "Show or hide the demo playback panel."],
      ["bind f9 demoui", "Toggle the panel with F9 while reviewing."],
    ],
    related: ["playdemo", "demo_gototick", "demo_togglepause", "demo_timescale"],
  },
  {
    name: "demo_togglepause",
    type: "command",
    summary: "demo_togglepause pauses demo playback if it is running and resumes it if it is paused.",
    details: [
      "One command, two states: each use flips between playing and paused. That makes it the natural choice for a key binding, in the same way a space bar pauses a video player. The separate commands demo_pause and demo_resume exist as well for when you need a definite result.",
      "Pausing is how you take a careful look at a single moment: where a crosshair was when a shot was fired, what a player could see as they came round a corner, or the exact tick a grenade was released. Combine it with slow motion from demo_timescale to step through a fight in small increments. You can also switch to another player's view around the same moment, to compare what each of them could see.",
    ],
    examples: [
      ["demo_togglepause", "Pause or resume the demo."],
      ["bind space demo_togglepause", "Use the space bar as a pause key while reviewing (rebind jump afterwards)."],
    ],
    related: ["demoui", "demo_timescale", "demo_gototick", "playdemo"],
  },
  {
    name: "demo_timescale",
    type: "command",
    syntax: "demo_timescale <speed>",
    summary: "demo_timescale sets demo playback speed: 1 is normal, values below 1 are slow motion and values above 1 fast-forward.",
    details: [
      "The number is a multiplier on playback speed. 0.5 plays at half speed, 0.25 at quarter speed, 2 at double speed and so on. It affects only demo playback and needs no cheats, unlike host_timescale, which changes the speed of a live server.",
      "Slow motion is essential for fair review. At full speed a fast flick can look inexplicable; at quarter speed you can usually see whether the crosshair travelled smoothly to a visible target or snapped to something the player had no way of knowing about. Fast-forward is for getting through buy time and quiet stretches.",
      "Be careful with conclusions drawn from very slow playback. Valve's notes on TrueView point out that playback does not reproduce the precise timing of rendered frames, so some differences from what the player really saw remain, especially in very slow motion. A demo is strong context, not a frame-perfect recording.",
    ],
    examples: [
      ["demo_timescale 0.25", "Quarter-speed slow motion."],
      ["demo_timescale 4", "Fast-forward at four times normal speed."],
      ["demo_timescale 1", "Normal playback speed."],
    ],
    related: ["demo_togglepause", "demo_gototick", "cl_demo_predict", "host_timescale"],
    src: [NOTES.trueView],
  },
  {
    name: "demo_gototick",
    type: "command",
    syntax: "demo_gototick <tick>",
    summary: "demo_gototick jumps demo playback to the tick number you give it.",
    details: [
      "Demos are divided into ticks, the server's time steps. CS2 servers run 64 ticks per second, so a minute of play is 3,840 ticks. This command moves playback straight to a given tick, which is far more exact than dragging a timeline.",
      "Its real value is repeatability. If you note the tick at which something happens, you, a teammate or a reviewer can return to precisely that moment at any time. Writing down the round number together with a tick is the clearest way to reference a moment in a demo when preparing a report or asking someone for a second opinion.",
      "To find the current tick, look at the demo playback panel opened by demoui. Jumping backwards can take a moment, because the game has to rebuild the state from an earlier point. A sibling command, demo_goto, is described by the game as skipping to a location in the demo.",
    ],
    examples: [
      ["demo_gototick 48000", "Jump to tick 48000."],
      ["demo_gototick 48000; demo_timescale 0.5", "Jump to a moment and watch it at half speed."],
    ],
    related: ["demoui", "demo_timescale", "demo_togglepause", "playdemo"],
  },
  {
    name: "cl_demo_predict",
    type: "cvar",
    def: "1",
    values: "0 disabled, 1 only if the demo version matches, 2 always",
    summary: "cl_demo_predict controls TrueView demo playback, which re-runs client prediction to show what the recorded player saw more accurately: 0 off, 1 when versions match (default), 2 always.",
    details: [
      "TrueView was added on 4 November 2025. A normal demo shows the server's view of events. TrueView reconstructs the observed player's own experience by running client-side prediction again during playback, so things like their view at the moment of a click line up more closely with what happened on their screen.",
      "The default of 1 enables it only when the demo was recorded on the same client version you are playing it back with. Valve's notes explain that TrueView might not work properly on old demos, which is why it is disabled for them by default, and that setting the value to 2 overrides the check. Use 2 with caution on old files, and set 0 if you specifically want the plain server-side view.",
      "Valve is clear about the limits. TrueView does not recreate the exact timing of rendered frames. The frame on which the mouse was clicked is shown accurately to the nearest playback frame, but reaction effects such as recoil, muzzle flash and blood are shown at slightly different times than in live play. Keep that in mind before treating any single frame as proof of anything.",
    ],
    examples: [
      ["cl_demo_predict 2", "Force TrueView even when the demo version does not match."],
      ["cl_demo_predict 0", "Disable TrueView and watch the standard view."],
    ],
    related: ["playdemo", "demo_timescale", "spec_show_xray", "demo_gototick"],
    src: [NOTES.trueView],
  },
  {
    name: "spec_show_xray",
    type: "cvar",
    def: "1",
    values: "0 or 1",
    summary: "spec_show_xray 1 shows player outlines and names through walls while you are spectating or watching a demo; 0 hides them.",
    details: [
      "X-ray is a spectator aid. With it on, players are outlined so that you can see them through walls. The game's description adds that who you can see depends on your team and the mode: as a dead player in a competitive match you see teammates only, while in a demo or as a full spectator you can see everyone.",
      "For demo review, the most informative habit is to watch a suspicious sequence twice. First with x-ray off, to see only what the player could see and judge whether their decisions make sense on that information. Then with x-ray on, to see where opponents really were and whether the player's crosshair followed them through cover. Neither view alone tells the full story, and outlines seen in a replay were not visible to the player at the time.",
      "This is a spectating option, not a wallhack: it has no effect while you are alive and playing.",
    ],
    examples: [
      ["spec_show_xray 0", "Hide outlines to see only what the player could see."],
      ["bind x \"toggle spec_show_xray\"", "Switch x-ray on and off with one key during review."],
    ],
    related: ["spec_player", "cl_demo_predict", "demo_timescale", "spec_goto"],
  },
  {
    name: "spec_player",
    type: "command",
    syntax: "spec_player <name or slot>",
    summary: "spec_player switches your spectator view to a specific player, chosen by name or slot number.",
    details: [
      "While spectating or watching a demo, the usual way to change target is to click through players one at a time. This command jumps directly to the one you want. It accepts a player name or a slot number.",
      "Valve's 16 February 2024 notes confirm that spec_player works in CSTV and in demo playback as well as in live spectating. That makes it useful for review: bind a few keys to the players you are interested in and you can swap between two points of view on the same moment without cycling through the whole server. The commands spec_next and spec_prev remain available for stepping through players in order, and spec_mode changes between first-person, chase and free camera views.",
    ],
    examples: [
      ["spec_player 3", "Watch the player in slot 3."],
      ["spec_player Alex", "Watch the player whose name matches Alex."],
    ],
    related: ["spec_goto", "spec_show_xray", "demoui", "playdemo"],
    src: [NOTES.telemetry],
  },
  {
    name: "spec_goto",
    type: "command",
    syntax: "spec_goto <x> <y> <z> <pitch> <yaw>",
    summary: "spec_goto moves the free spectator camera to exact map coordinates and view angles.",
    details: [
      "The command takes a position (x, y, z) and a view direction (pitch and yaw) and places the spectator camera there. It is the spectator's equivalent of setpos, but it needs no cheats because it only moves a camera.",
      "Its strength is consistency. Observers and content creators use it to return to the same overview shot of a bombsite every time, and reviewers use it to look at a fight from a fixed, neutral angle instead of through one player's eyes. Save the lines you like in a config and bind them to keys for instant camera positions. Valve's February 2024 notes state that spec_goto works in CSTV and demo playback, so the same saved shots can be reused across matches on the same map.",
    ],
    examples: [
      ["spec_goto -480 1200 320 25 -90", "Move the camera to a position looking down at 25 degrees, facing yaw -90."],
      ["bind kp_1 \"spec_goto -480 1200 320 25 -90\"", "Store a camera position on a numpad key."],
    ],
    related: ["spec_player", "spec_show_xray", "setpos", "demoui"],
    src: [NOTES.telemetry],
  },
  {
    name: "tv_delay",
    type: "cvar",
    def: "120",
    values: "0 to 960 (seconds)",
    server: true,
    summary: "tv_delay sets how many seconds CSTV broadcasts lag behind the live match, from 0 to 960; the code default is 120.",
    details: [
      "CSTV is the spectator broadcast system built into the game server. The delay exists to stop ghosting: if spectators saw the match live, they could pass information to players. A delay means that by the time a spectator sees a position, it is no longer useful.",
      "The built-in default is 120 seconds, and Valve's competitive game mode config sets 105. Tournament and scrim servers choose values to suit their needs. Since 13 November 2024 the game allows tv_delay and tv_delay1 to be set below 6 seconds, which suits casting set-ups that handle delay elsewhere.",
      "The delay also interacts with recording. By default a CSTV demo started with tv_record begins from the delayed point; the tv_record_immediate setting makes recording start at the moment the command is executed instead. It is a server setting and has no effect on a client.",
    ],
    examples: [
      ["tv_delay 105", "The delay used by Valve's competitive config."],
      ["tv_delay 0", "No broadcast delay, for private review servers."],
    ],
    related: ["playdemo", "spec_player", "mp_pause_match", "sv_cheats"],
    src: [SRC.competitiveCfg, NOTES.tvDelay],
  },
]);
