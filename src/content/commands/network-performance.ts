import { define, NOTES } from "./types";

export const networkPerformanceCommands = define("network-performance", [
  {
    name: "fps_max",
    type: "cvar",
    def: "120",
    values: "0 = no limit, otherwise a frame rate cap",
    summary: "fps_max caps your in-game frame rate; 0 removes the cap, and the default in the current build is 120.",
    details: [
      "The frame limiter stops the game rendering faster than the number you give it. Setting 0 means unlimited. The same value is exposed in the video settings as the Maximum FPS In Game slider, which Valve added in June 2024.",
      "There are two schools of thought. Uncapped frame rates give the lowest input latency when your system has headroom, at the cost of heat, noise and frame-time swings when the rate jumps around. A cap slightly below what your PC can always hold gives steadier frame pacing, and a cap a few frames under your refresh rate is the usual choice when using a variable refresh rate display. Whichever you choose, set it before you join a match: since the 14 August 2025 update fps_max can no longer be changed while connected to a server. Menus have their own limit, fps_max_ui.",
    ],
    examples: [
      ["fps_max 0", "Remove the frame rate cap."],
      ["fps_max 237", "Cap just under a 240 Hz refresh rate for use with G-Sync or FreeSync."],
    ],
    related: ["fps_max_ui", "cl_showfps", "cl_hud_telemetry_frametime_show", "cl_ticktiming"],
    src: [NOTES.fpsSliders, NOTES.fpsLocked],
  },
  {
    name: "fps_max_ui",
    type: "cvar",
    def: "0",
    values: "0 = no limit, otherwise a frame rate cap",
    summary: "fps_max_ui caps the frame rate while menus are displayed; the default of 0 means no separate menu limit.",
    details: [
      "The main menu, inventory and other interface screens do not benefit from hundreds of frames per second, yet an uncapped menu can push a graphics card to full load while you are simply waiting in a queue. This variable applies a separate cap whenever the game UI is displayed.",
      "It corresponds to the Maximum FPS In Menus slider added in the June 2024 update. A value such as 60 or 120 keeps the menus smooth while cutting power draw, temperature and fan noise between matches. It does not affect the frame rate during play, which is governed by fps_max. If you alt-tab a lot while queueing, pairing a menu cap with snd_mute_losefocus 0 is a comfortable setup: the PC stays cool and you still hear the match-found sound.",
    ],
    examples: [
      ["fps_max_ui 120", "Limit menus to 120 frames per second."],
      ["fps_max_ui 0", "Default: no separate limit for menus."],
    ],
    related: ["fps_max", "cl_showfps", "snd_mute_losefocus", "cl_hud_telemetry_frametime_show"],
    src: [NOTES.fpsSliders],
  },
  {
    name: "cl_showfps",
    type: "cvar",
    def: "0",
    values: "0 off, 1 FPS, 2 smoothed FPS, 3 server ms, 4 FPS and log to file",
    summary: "cl_showfps draws a simple frame rate counter at the top of the screen: 1 shows FPS, 2 a smoothed value, 3 server frame time and 4 also logs to a file.",
    details: [
      "This is the quickest way to see your frame rate from the console. Mode 1 shows the instantaneous value, which jumps around; mode 2 averages it so it is easier to read; mode 3 reports server timing in milliseconds, which is mainly of interest when you are hosting; mode 4 shows the frame rate and writes a log.",
      "It is not a replacement for net_graph. That CS:GO overlay does not exist in CS2, and the nearest equivalents are the telemetry settings that show frame time, ping and packet problems in a corner of the HUD. For an at-a-glance number during practice, cl_showfps is fine; for diagnosing stutter or network trouble, the telemetry HUD and the cl_ticktiming report tell you far more. The counter is not saved between sessions, so add the line to your autoexec if you always want it.",
    ],
    examples: [
      ["cl_showfps 1", "Show the current frame rate."],
      ["cl_showfps 0", "Hide the counter."],
    ],
    related: ["cl_hud_telemetry_frametime_show", "fps_max", "cl_hud_telemetry_ping_show", "cl_ticktiming"],
  },
  {
    name: "cl_hud_telemetry_frametime_show",
    type: "cvar",
    def: "1",
    values: "0 never, 1 only when poor, 2 always",
    summary: "cl_hud_telemetry_frametime_show displays frame time and FPS in the HUD telemetry panel: 0 never, 1 only when performance is poor (default), 2 always.",
    details: [
      "CS2 replaced the old net_graph overlay with a small telemetry readout. This variable controls the frame time part of it. On the default setting the readout stays hidden and appears only when frame time crosses the 'poor' threshold; a value of 2 keeps it on screen permanently.",
      "Frame time is the more honest performance number. An average of 300 FPS can hide occasional long frames that you feel as stutter, and a frame time readout exposes them. What counts as poor is set by a companion variable, cl_hud_telemetry_frametime_poor. The same options are available in the game settings under the telemetry section, so you do not need the console to use them, but a single line in an autoexec is a convenient way to keep your preferred display across reinstalls.",
    ],
    examples: [
      ["cl_hud_telemetry_frametime_show 2", "Always show frame time and FPS."],
      ["cl_hud_telemetry_frametime_show 0", "Never show the frame time readout."],
    ],
    related: ["cl_hud_telemetry_ping_show", "cl_hud_telemetry_net_misdelivery_show", "cl_showfps", "fps_max"],
    src: [NOTES.telemetry],
  },
  {
    name: "cl_hud_telemetry_ping_show",
    type: "cvar",
    def: "1",
    values: "0 never, 1 only in poor conditions, 2 always",
    summary: "cl_hud_telemetry_ping_show displays your ping in the HUD telemetry panel: 0 never, 1 only when it is poor (default), 2 always.",
    details: [
      "Ping is the round-trip time between you and the server in milliseconds. With the default setting the game shows it only when it rises above the 'poor' threshold, which is 100 ms unless you change cl_hud_telemetry_ping_poor. Setting 2 keeps the number visible at all times.",
      "An always-on ping display is useful when you suspect routing problems, or when you play across regions and want to know before the round starts whether peeks will feel delayed. Remember that a stable ping matters more than a low one: a steady 50 ms plays better than a connection that swings between 20 and 90. For that kind of problem, look at the packet misdelivery readout as well, since loss and jitter do not show up in the ping figure. The scoreboard also lists everyone's ping.",
    ],
    examples: [
      ["cl_hud_telemetry_ping_show 2", "Always show your ping."],
      ["cl_hud_telemetry_ping_show 1", "Default: show ping only when it is poor."],
    ],
    related: ["cl_hud_telemetry_net_misdelivery_show", "cl_hud_telemetry_frametime_show", "cl_hud_telemetry_serverrecvmargin_graph_show", "mm_dedicated_search_maxping"],
    src: [NOTES.telemetry],
  },
  {
    name: "cl_hud_telemetry_net_misdelivery_show",
    type: "cvar",
    def: "1",
    values: "0 never, 1 only in poor conditions, 2 always",
    summary: "cl_hud_telemetry_net_misdelivery_show displays the percentage of commands and server updates lost or late on your connection: 0 never, 1 when poor (default), 2 always.",
    details: [
      "Packet problems are what make hits feel wrong on a connection with a perfectly normal ping. This readout shows the share of your user commands and of the server's snapshots that failed to arrive in time to be used. Anything consistently above zero means the game is filling gaps for you.",
      "The default shows the figure only when it passes the 'poor' threshold, which is 2 percent unless you change cl_hud_telemetry_net_misdelivery_poor. Set it to 2 while troubleshooting so you can see small but constant losses that the automatic mode would hide. If you want to know whether the cause is loss, late delivery or jitter, turn on cl_hud_telemetry_net_detailed for a breakdown. Persistent misdelivery is a reason to try a wired connection, and one of the few situations where raising cl_net_buffer_ticks is worth the extra delay.",
    ],
    examples: [
      ["cl_hud_telemetry_net_misdelivery_show 2", "Always show the packet misdelivery percentage."],
      ["cl_hud_telemetry_net_misdelivery_show 2; cl_hud_telemetry_net_detailed 2", "Show misdelivery with a breakdown of loss, late delivery and jitter."],
    ],
    related: ["cl_hud_telemetry_ping_show", "cl_net_buffer_ticks", "cl_hud_telemetry_serverrecvmargin_graph_show", "cl_ticktiming"],
    src: [NOTES.telemetry],
  },
  {
    name: "cl_hud_telemetry_serverrecvmargin_graph_show",
    type: "cvar",
    def: "0",
    values: "0 never, 1 only when there are command queue problems, 2 always",
    summary: "cl_hud_telemetry_serverrecvmargin_graph_show draws a graph of how early or late your inputs reach the server; it is the official replacement for cq_netgraph.",
    details: [
      "The server runs your inputs at fixed ticks, and it needs each command to arrive slightly before the tick it belongs to. The receive margin is that safety gap. This graph plots it over time, so you can see whether your commands arrive comfortably early, barely in time or late.",
      "Valve's 16 February 2024 notes state that cq_netgraph and cq_netgraph_problem_show_auto were deleted and that this variable should be used instead. If an old guide tells you to type cq_netgraph 1, this is the command you want. Mode 1 shows the graph only when the game detects command queue problems; mode 2 keeps it visible. A graph that repeatedly dips to or below zero means inputs are being dropped or delayed on the way to the server, which you may feel as shots or movement registering late. It is a diagnostic view and most players can leave it off.",
    ],
    examples: [
      ["cl_hud_telemetry_serverrecvmargin_graph_show 2", "Always draw the server receive margin graph."],
      ["cl_hud_telemetry_serverrecvmargin_graph_show 1", "Draw it only when command queue problems are detected."],
    ],
    related: ["cl_hud_telemetry_net_misdelivery_show", "cl_hud_telemetry_ping_show", "cl_ticktiming", "cl_net_buffer_ticks"],
    src: [NOTES.telemetry],
  },
  {
    name: "cl_net_buffer_ticks",
    type: "cvar",
    def: "0",
    values: "0 to 2 (ticks)",
    summary: "cl_net_buffer_ticks adds 0, 1 or 2 ticks of buffering to smooth over packet loss, at the cost of a little extra delay; the default is 0.",
    details: [
      "This is the console name for the Buffering to smooth over packet loss setting. Each tick of buffering holds server updates and your commands slightly longer, which gives late packets time to arrive before they are needed. On a clean connection the default of 0 is best, because any buffer is added latency.",
      "If the telemetry readout shows steady misdelivery and you see players teleport or feel hits registering inconsistently, try 1, and 2 if problems persist. One tick at CS2's tick rate is roughly 16 milliseconds. The variable's own description notes that it controls cl_interp_ratio, which you should not modify directly; that, together with cl_interp becoming read-only in February 2024, is why this setting is now the supported way to trade delay for smoothness. Old configs that set cl_interp, cl_updaterate or cl_cmdrate have no place in CS2.",
    ],
    examples: [
      ["cl_net_buffer_ticks 0", "No extra buffering; lowest delay on a stable connection."],
      ["cl_net_buffer_ticks 1", "One tick of buffering to hide occasional packet loss."],
    ],
    related: ["cl_interp", "cl_hud_telemetry_net_misdelivery_show", "cl_ticktiming", "cl_hud_telemetry_serverrecvmargin_graph_show"],
    src: [NOTES.interp],
  },
  {
    name: "cl_interp",
    type: "command",
    summary: "cl_interp prints the interpolation delay your client is currently using; in CS2 it is read-only and can no longer be set.",
    details: [
      "In CS:GO, cl_interp was a variable that players tuned alongside cl_interp_ratio and the update and command rates. In CS2 it is a command that reports the effective client interpolation amount as a time. Typing a number after it does not change anything.",
      "Valve made the change on 8 February 2024, explaining that some players had scripts setting the value very high, which caused severe rubber-banding. The notes point to the Buffering to smooth over packet loss setting, cl_net_buffer_ticks, as the way to adjust interpolation instead. The related CS:GO variables cl_updaterate and cl_cmdrate are not present in the current build at all. So if you are cleaning up an old autoexec, delete those lines; they are either ignored or produce an unknown command message. Use cl_interp only to read the current value, for example after changing the buffering setting.",
    ],
    examples: [
      ["cl_interp", "Print the interpolation delay currently in effect."],
      ["cl_net_buffer_ticks 1; cl_interp", "Change buffering, then read the resulting interpolation amount."],
    ],
    related: ["cl_net_buffer_ticks", "cl_ticktiming", "cl_hud_telemetry_net_misdelivery_show", "cl_hud_telemetry_ping_show"],
    src: [NOTES.interp],
  },
  {
    name: "cl_ticktiming",
    type: "command",
    syntax: "cl_ticktiming {print|<interval>} [summary|detail]",
    summary: "cl_ticktiming prints a report that breaks down where your latency comes from, or repeats that report at an interval you choose.",
    details: [
      "Valve added this command on 7 February 2024 and describes it as printing a report breaking down the various sources of latency. Ping alone tells you only part of the story: the delay you experience also includes time spent in your own frame, in the client and server command queues, and in interpolation. The report lists these parts separately.",
      "Run it with print for a single report, or give it a number to have the report repeated at that interval. The optional second argument chooses between a short summary and a detailed breakdown. It is the right tool when the game feels delayed but your ping looks normal, because it shows whether the time is being lost on the network, in buffering or in rendering. Use it alongside the telemetry HUD: the HUD tells you that something is wrong during play, and this report helps you see what.",
    ],
    examples: [
      ["cl_ticktiming print", "Print one latency report now."],
      ["cl_ticktiming print detail", "Print one report with the detailed breakdown."],
    ],
    related: ["cl_interp", "cl_net_buffer_ticks", "cl_hud_telemetry_serverrecvmargin_graph_show", "cl_hud_telemetry_ping_show"],
    src: [NOTES.ticktiming],
  },
  {
    name: "mm_dedicated_search_maxping",
    type: "cvar",
    def: "150",
    values: "25 to 350 (milliseconds)",
    summary: "mm_dedicated_search_maxping sets the highest ping you are willing to accept when matchmaking looks for a server, from 25 to 350 ms; the default is 150.",
    details: [
      "This is the console form of the Max Acceptable Matchmaking Ping setting. It tells the matchmaker the longest ping to official servers that you would prefer. The game's own description calls it the longest preferred ping, and that wording matters: it is a preference, not a guarantee, and you can still be placed on a slower server when nothing closer is available.",
      "Lowering it keeps you on nearby servers and usually gives better hit registration, but too low a value can lengthen queue times, especially at quiet hours or in regions with few data centres. A sensible approach is to check your typical ping to your nearest servers and set the limit a little above that. The value is clamped to between 25 and 350. It has no effect on community servers, which you join directly and whose ping is whatever your route to them gives.",
    ],
    examples: [
      ["mm_dedicated_search_maxping 60", "Prefer official servers with a ping of 60 ms or less."],
      ["mm_dedicated_search_maxping 150", "Default preference."],
    ],
    related: ["cl_hud_telemetry_ping_show", "connect", "cl_net_buffer_ticks", "cl_ticktiming"],
  },
  {
    name: "r_fullscreen_gamma",
    type: "cvar",
    def: "2.2",
    values: "1 to 4",
    summary: "r_fullscreen_gamma sets screen gamma (the Brightness slider) in exclusive fullscreen, from 1 to 4; lower numbers are brighter and the default is 2.2.",
    details: [
      "Gamma changes how mid-tones are displayed without moving pure black or pure white. A lower value lifts shadows so dark corners are easier to see into; a higher value deepens them. The default of 2.2 is the standard display gamma.",
      "The important caveat is in the name: it only applies in fullscreen modes. If you play in windowed or borderless windowed mode, changing it does nothing and you need to adjust brightness through your monitor or graphics driver instead. Valve added range clamps to the variable in September 2023, so values outside 1 to 4 are not accepted. Going far below 2 washes out the image and reduces contrast between player models and backgrounds, so small changes such as 2.0 or 1.8 are more useful than extreme ones.",
    ],
    examples: [
      ["r_fullscreen_gamma 1.9", "Slightly brighter mid-tones in fullscreen."],
      ["r_fullscreen_gamma 2.2", "Default gamma."],
    ],
    related: ["fps_max", "cl_showfps", "hud_scaling", "cl_hud_color"],
    src: ["https://store.steampowered.com/news/app/730/view/3747614808339498554"],
  },
]);
