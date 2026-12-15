// GENERATED from src/content/commands. Do not edit by hand.
// Regenerate with: UPDATE_COMMAND_INDEX=1 npx vitest run tests/unit/commands/search-index.test.ts
import type { CommandSearchItem } from "@/content/commands/search";
import type { CategoryOption } from "./commandSearch.logic";

export const COMMAND_INDEX: CommandSearchItem[] = [
 {
  "name": "cl_crosshairstyle",
  "slug": "cl-crosshairstyle",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshairstyle picks which of CS2's ten crosshair shapes you use; the default is 7 (Dynamic Quad) and 4 is the classic static cross.",
  "defaultValue": "7",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_length",
  "slug": "cl-crosshair-length",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_length sets how long each crosshair bar is, in pixels; the default is 8.",
  "defaultValue": "8",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_thickness",
  "slug": "cl-crosshair-thickness",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_thickness sets the width of the crosshair bars and circle in pixels; the default is 2.",
  "defaultValue": "2",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_gap",
  "slug": "cl-crosshair-gap",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_gap sets the empty space between the crosshair centre and the start of each bar; the default is 4.",
  "defaultValue": "4",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshairdot",
  "slug": "cl-crosshairdot",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshairdot draws a dot in the exact centre of your crosshair when set to 1; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_t",
  "slug": "cl-crosshair-t",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_t hides the top bar of the crosshair, turning the cross into a T shape; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_drawoutline",
  "slug": "cl-crosshair-drawoutline",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_drawoutline controls the outline around your crosshair: 0 is none, 1 is a full outline and 2 is a half outline.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshaircolor_r",
  "slug": "cl-crosshaircolor-r",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshaircolor_r sets the red component of your crosshair colour from 0 to 255; the default is 0.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshaircolor_g",
  "slug": "cl-crosshaircolor-g",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshaircolor_g sets the green component of your crosshair colour from 0 to 255; the default is 255.",
  "defaultValue": "255",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshaircolor_b",
  "slug": "cl-crosshaircolor-b",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshaircolor_b sets the blue component of your crosshair colour from 0 to 255; the default is 0.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshaircolor_a",
  "slug": "cl-crosshaircolor-a",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshaircolor_a sets crosshair opacity from 0 (invisible) to 255 (solid); the default is 255.",
  "defaultValue": "255",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_recoil",
  "slug": "cl-crosshair-recoil",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_recoil makes the crosshair follow your weapon's recoil while spraying; in the current build it is on by default.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_crosshair_dynamic_spread_limit",
  "slug": "cl-crosshair-dynamic-spread-limit",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_crosshair_dynamic_spread_limit caps how far the dynamic crosshair styles are allowed to open at maximum inaccuracy; the default is 255.",
  "defaultValue": "255",
  "requiresCheats": false
 },
 {
  "name": "cl_grenadecrosshair_smoke",
  "slug": "cl-grenadecrosshair-smoke",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_grenadecrosshair_smoke turns the line-up reticle for smoke grenades on or off; it is on by default.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_grenadecrosshairdelay_smoke",
  "slug": "cl-grenadecrosshairdelay-smoke",
  "category": "crosshair",
  "type": "cvar",
  "summary": "cl_grenadecrosshairdelay_smoke sets how many seconds you must hold a smoke's pin before the line-up reticle appears; the default is 2.",
  "defaultValue": "2",
  "requiresCheats": false
 },
 {
  "name": "viewmodel_fov",
  "slug": "viewmodel-fov",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "viewmodel_fov sets how wide the first-person weapon model is drawn, from 60 (default) to 68; it does not change your actual field of view.",
  "defaultValue": "60",
  "requiresCheats": false
 },
 {
  "name": "viewmodel_offset_x",
  "slug": "viewmodel-offset-x",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "viewmodel_offset_x in CS2 moves the on-screen model horizontally. Try 2.5 for the outer limit or enter 1 to reset. The range is -2 to 2.5.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "viewmodel_offset_y",
  "slug": "viewmodel-offset-y",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "viewmodel_offset_y moves your weapon model closer to or further from the camera, from -2 to 2; the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "viewmodel_offset_z",
  "slug": "viewmodel-offset-z",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "viewmodel_offset_z raises or lowers your weapon model on screen, from -2 to 2; the default is -1.",
  "defaultValue": "-1",
  "requiresCheats": false
 },
 {
  "name": "viewmodel_presetpos",
  "slug": "viewmodel-presetpos",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "viewmodel_presetpos applies one of the built-in weapon position presets: 1 is Desktop (default) and 2 is Classic.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_prefer_lefthanded",
  "slug": "cl-prefer-lefthanded",
  "category": "viewmodel",
  "type": "cvar",
  "summary": "cl_prefer_lefthanded sets which hand holds your weapon by default: 1 for left, 0 (default) for right.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "switchhands",
  "slug": "switchhands",
  "category": "viewmodel",
  "type": "command",
  "summary": "switchhands swaps your weapon to the other hand immediately; it is bound to H by default.",
  "requiresCheats": false
 },
 {
  "name": "switchhandsleft",
  "slug": "switchhandsleft",
  "category": "viewmodel",
  "type": "command",
  "summary": "switchhandsleft moves your weapon to the left hand, no matter which hand it is in now.",
  "requiresCheats": false
 },
 {
  "name": "switchhandsright",
  "slug": "switchhandsright",
  "category": "viewmodel",
  "type": "command",
  "summary": "switchhandsright moves your weapon to the right hand, no matter which hand it is in now.",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_scale",
  "slug": "cl-radar-scale",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_scale sets how zoomed in the radar map is, from 0.25 (whole map visible) to 1.0 (closest); the default is 0.7.",
  "defaultValue": "0.7",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_scale_alternate",
  "slug": "cl-radar-scale-alternate",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_scale_alternate stores a second radar zoom level that you switch to with toggleradarscale; the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "toggleradarscale",
  "slug": "toggleradarscale",
  "category": "hud-radar",
  "type": "command",
  "summary": "toggleradarscale switches the radar between your normal zoom (cl_radar_scale) and your alternate zoom (cl_radar_scale_alternate).",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_always_centered",
  "slug": "cl-radar-always-centered",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_always_centered keeps you in the middle of the radar when set to 1 (default); set it to 0 so the radar uses its full area near map edges.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_rotate",
  "slug": "cl-radar-rotate",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_rotate makes the radar turn with your view when set to 1 (default); set it to 0 for a fixed, north-up radar.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_icon_scale_min",
  "slug": "cl-radar-icon-scale-min",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_icon_scale_min sets the smallest size player icons may shrink to on the radar, from 0.4 to 1.25; the default is 0.6.",
  "defaultValue": "0.6",
  "requiresCheats": false
 },
 {
  "name": "cl_radar_square_with_scoreboard",
  "slug": "cl-radar-square-with-scoreboard",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_radar_square_with_scoreboard switches the radar to a larger square view while the scoreboard is open; it is on by default.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_radar_scale",
  "slug": "cl-hud-radar-scale",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_hud_radar_scale changes the size of the radar panel on your HUD, from 0.8 to 1.3; the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_color",
  "slug": "cl-hud-color",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_hud_color sets the colour of your HUD from a list of thirteen presets; the default 0 follows your team colour.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "hud_scaling",
  "slug": "hud-scaling",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "hud_scaling resizes the whole HUD, from 0.9 to 1.1 in the current build; the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "safezonex",
  "slug": "safezonex",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "safezonex sets how much of the screen width the HUD may use; 1 (default) is the full width and lower values pull the HUD in from the left and right edges.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "safezoney",
  "slug": "safezoney",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "safezoney sets how much of the screen height the HUD may use, from 0.8 to 1; the default of 1 uses the full height.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_showloadout",
  "slug": "cl-showloadout",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_showloadout keeps your weapon and grenade list visible on the HUD when set to 1 (default); 0 hides it until you switch weapons.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_teamid_overhead_mode",
  "slug": "cl-teamid-overhead-mode",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_teamid_overhead_mode controls the markers shown above teammates: 0 is off, 1 pips only, 2 adds names and 3 (default) adds equipment.",
  "defaultValue": "3",
  "requiresCheats": false
 },
 {
  "name": "cl_teammate_colors_show",
  "slug": "cl-teammate-colors-show",
  "category": "hud-radar",
  "type": "cvar",
  "summary": "cl_teammate_colors_show gives each teammate a distinct colour on the radar and scoreboard in competitive modes: 1 shows colours and 2 adds letters.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "sensitivity",
  "slug": "sensitivity",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "sensitivity is your in-game mouse sensitivity multiplier; the default is 1.25 and the current build accepts 0.0001 to 8.",
  "defaultValue": "1.25",
  "requiresCheats": false
 },
 {
  "name": "zoom_sensitivity_ratio",
  "slug": "zoom-sensitivity-ratio",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "zoom_sensitivity_ratio scales your mouse sensitivity while scoped or zoomed; the default is 1 and the range is 0.01 to 3.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "m_yaw",
  "slug": "m-yaw",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "m_yaw is the horizontal mouse factor: degrees turned per mouse count at sensitivity 1; the default is 0.022.",
  "defaultValue": "0.022",
  "requiresCheats": false
 },
 {
  "name": "m_pitch",
  "slug": "m-pitch",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "m_pitch is the vertical mouse factor: degrees of up or down movement per mouse count at sensitivity 1; the default is 0.022.",
  "defaultValue": "0.022",
  "requiresCheats": false
 },
 {
  "name": "mouse_inverty",
  "slug": "mouse-inverty",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "mouse_inverty reverses vertical mouse movement when set to 1, so pushing the mouse forward looks down; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_use_opens_buy_menu",
  "slug": "cl-use-opens-buy-menu",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "cl_use_opens_buy_menu makes your use key (E) open the buy menu while you stand in a buy zone when set to 1; it is off by default in the current build.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_debounce_zoom",
  "slug": "cl-debounce-zoom",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "cl_debounce_zoom stops a held secondary-fire button from cycling through zoom levels when set to 1 (default); each press changes zoom once.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_sniper_auto_rezoom",
  "slug": "cl-sniper-auto-rezoom",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "cl_sniper_auto_rezoom automatically scopes you back in after firing a bolt-action sniper rifle when set to 1 (default).",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "cl_allow_multi_input_binds",
  "slug": "cl-allow-multi-input-binds",
  "category": "mouse-input",
  "type": "cvar",
  "summary": "cl_allow_multi_input_binds re-enables binds that fire several movement or attack actions at once, such as jump-throw binds; it is cheat-protected, so it only works with sv_cheats 1.",
  "defaultValue": "false",
  "requiresCheats": true
 },
 {
  "name": "volume",
  "slug": "volume",
  "category": "audio",
  "type": "cvar",
  "summary": "volume is the master sound volume for CS2, from 0 (silent) to 1 (full); the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "snd_voipvolume",
  "slug": "snd-voipvolume",
  "category": "audio",
  "type": "cvar",
  "summary": "snd_voipvolume sets how loud other players' voice chat is, from 0 to 2; the default is 1.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "voice_modenable",
  "slug": "voice-modenable",
  "category": "audio",
  "type": "cvar",
  "summary": "voice_modenable switches in-game voice chat on (1, default) or off (0) for you.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "voice_loopback",
  "slug": "voice-loopback",
  "category": "audio",
  "type": "cvar",
  "summary": "voice_loopback plays your own microphone back to you while you transmit when set to 1, so you can check how you sound; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "snd_mute_losefocus",
  "slug": "snd-mute-losefocus",
  "category": "audio",
  "type": "cvar",
  "summary": "snd_mute_losefocus silences CS2 whenever its window is not in focus when set to 1 (default); set it to 0 to keep hearing the game while alt-tabbed.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "snd_mute_mvp_music_live_players",
  "slug": "snd-mute-mvp-music-live-players",
  "category": "audio",
  "type": "cvar",
  "summary": "snd_mute_mvp_music_live_players mutes the MVP anthem whenever players from both teams are still alive at the end of a round; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_mute_enemy_team",
  "slug": "cl-mute-enemy-team",
  "category": "audio",
  "type": "cvar",
  "summary": "cl_mute_enemy_team blocks all communication from players on the enemy team when set to 1; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "cl_mute_all_but_friends_and_party",
  "slug": "cl-mute-all-but-friends-and-party",
  "category": "audio",
  "type": "cvar",
  "summary": "cl_mute_all_but_friends_and_party lets you hear only Steam friends and party members: 1 applies it in non-competitive modes, 2 in every mode.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "+voicerecord",
  "slug": "plus-voicerecord",
  "category": "audio",
  "type": "command",
  "summary": "+voicerecord is the push-to-talk action: your microphone transmits while the bound key is held (Mouse4 by default).",
  "requiresCheats": false
 },
 {
  "name": "fps_max",
  "slug": "fps-max",
  "category": "network-performance",
  "type": "cvar",
  "summary": "fps_max caps your in-game frame rate; 0 removes the cap, and the default in the current build is 120.",
  "defaultValue": "120",
  "requiresCheats": false
 },
 {
  "name": "fps_max_ui",
  "slug": "fps-max-ui",
  "category": "network-performance",
  "type": "cvar",
  "summary": "fps_max_ui caps the frame rate while menus are displayed; the default of 0 means no separate menu limit.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_showfps",
  "slug": "cl-showfps",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_showfps draws a simple frame rate counter at the top of the screen: 1 shows FPS, 2 a smoothed value, 3 server frame time and 4 also logs to a file.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_telemetry_frametime_show",
  "slug": "cl-hud-telemetry-frametime-show",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_hud_telemetry_frametime_show displays frame time and FPS in the HUD telemetry panel: 0 never, 1 only when performance is poor (default), 2 always.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_telemetry_ping_show",
  "slug": "cl-hud-telemetry-ping-show",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_hud_telemetry_ping_show displays your ping in the HUD telemetry panel: 0 never, 1 only when it is poor (default), 2 always.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_telemetry_net_misdelivery_show",
  "slug": "cl-hud-telemetry-net-misdelivery-show",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_hud_telemetry_net_misdelivery_show displays the percentage of commands and server updates lost or late on your connection: 0 never, 1 when poor (default), 2 always.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "cl_hud_telemetry_serverrecvmargin_graph_show",
  "slug": "cl-hud-telemetry-serverrecvmargin-graph-show",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_hud_telemetry_serverrecvmargin_graph_show draws a graph of how early or late your inputs reach the server; it is the official replacement for cq_netgraph.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_net_buffer_ticks",
  "slug": "cl-net-buffer-ticks",
  "category": "network-performance",
  "type": "cvar",
  "summary": "cl_net_buffer_ticks adds 0, 1 or 2 ticks of buffering to smooth over packet loss, at the cost of a little extra delay; the default is 0.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "cl_interp",
  "slug": "cl-interp",
  "category": "network-performance",
  "type": "command",
  "summary": "cl_interp prints the interpolation delay your client is currently using; in CS2 it is read-only and can no longer be set.",
  "requiresCheats": false
 },
 {
  "name": "cl_ticktiming",
  "slug": "cl-ticktiming",
  "category": "network-performance",
  "type": "command",
  "summary": "cl_ticktiming prints a report that breaks down where your latency comes from, or repeats that report at an interval you choose.",
  "requiresCheats": false
 },
 {
  "name": "mm_dedicated_search_maxping",
  "slug": "mm-dedicated-search-maxping",
  "category": "network-performance",
  "type": "cvar",
  "summary": "mm_dedicated_search_maxping sets the highest ping you are willing to accept when matchmaking looks for a server, from 25 to 350 ms; the default is 150.",
  "defaultValue": "150",
  "requiresCheats": false
 },
 {
  "name": "r_fullscreen_gamma",
  "slug": "r-fullscreen-gamma",
  "category": "network-performance",
  "type": "cvar",
  "summary": "r_fullscreen_gamma sets screen gamma (the Brightness slider) in exclusive fullscreen, from 1 to 4; lower numbers are brighter and the default is 2.2.",
  "defaultValue": "2.2",
  "requiresCheats": false
 },
 {
  "name": "bind",
  "slug": "bind",
  "category": "binds-config",
  "type": "command",
  "summary": "bind assigns a console command to a key or mouse button, so pressing it runs that command.",
  "requiresCheats": false
 },
 {
  "name": "unbind",
  "slug": "unbind",
  "category": "binds-config",
  "type": "command",
  "summary": "unbind removes whatever command is assigned to a single key.",
  "requiresCheats": false
 },
 {
  "name": "unbindall",
  "slug": "unbindall",
  "category": "binds-config",
  "type": "command",
  "summary": "unbindall removes every key binding at once, leaving no key assigned to anything.",
  "requiresCheats": false
 },
 {
  "name": "binddefaults",
  "slug": "binddefaults",
  "category": "binds-config",
  "type": "command",
  "summary": "binddefaults resets every key to Valve's default binding.",
  "requiresCheats": false
 },
 {
  "name": "toggle",
  "slug": "toggle",
  "category": "binds-config",
  "type": "command",
  "summary": "toggle flips an on-off variable to its other state each time it runs.",
  "requiresCheats": false
 },
 {
  "name": "incrementvar",
  "slug": "incrementvar",
  "category": "binds-config",
  "type": "command",
  "summary": "incrementvar adds a fixed step to a variable each time it runs, within a minimum and maximum you set.",
  "requiresCheats": false
 },
 {
  "name": "alias",
  "slug": "alias",
  "category": "binds-config",
  "type": "command",
  "summary": "alias creates a new command name that runs one or more existing commands.",
  "requiresCheats": false
 },
 {
  "name": "exec",
  "slug": "exec",
  "category": "binds-config",
  "type": "command",
  "summary": "exec runs every line of a config (.cfg) file from the game's cfg folder.",
  "requiresCheats": false
 },
 {
  "name": "host_writeconfig",
  "slug": "host-writeconfig",
  "category": "binds-config",
  "type": "command",
  "summary": "host_writeconfig saves your current settings and key bindings to disk immediately.",
  "requiresCheats": false
 },
 {
  "name": "key_listboundkeys",
  "slug": "key-listboundkeys",
  "category": "binds-config",
  "type": "command",
  "summary": "key_listboundkeys prints every key that has a binding, together with the command it runs.",
  "requiresCheats": false
 },
 {
  "name": "echo",
  "slug": "echo",
  "category": "binds-config",
  "type": "command",
  "summary": "echo prints a line of text to the console.",
  "requiresCheats": false
 },
 {
  "name": "+jump",
  "slug": "plus-jump",
  "category": "binds-config",
  "type": "command",
  "summary": "+jump is the jump action; it is bound to Space by default and is often added to the mouse wheel as well.",
  "requiresCheats": false
 },
 {
  "name": "+duck",
  "slug": "plus-duck",
  "category": "binds-config",
  "type": "command",
  "summary": "+duck is the crouch action; it is bound to Ctrl by default and you crouch for as long as the key is held.",
  "requiresCheats": false
 },
 {
  "name": "slot1",
  "slug": "slot1",
  "category": "binds-config",
  "type": "command",
  "summary": "slot1 selects your primary weapon; it is the 1 key by default, and slot2 to slot13 select the other inventory slots.",
  "requiresCheats": false
 },
 {
  "name": "lastinv",
  "slug": "lastinv",
  "category": "binds-config",
  "type": "command",
  "summary": "lastinv switches to the weapon you were holding previously; it is bound to Q by default.",
  "requiresCheats": false
 },
 {
  "name": "drop",
  "slug": "drop",
  "category": "binds-config",
  "type": "command",
  "summary": "drop throws the weapon or item you are holding onto the ground; it is bound to G by default.",
  "requiresCheats": false
 },
 {
  "name": "buymenu",
  "slug": "buymenu",
  "category": "binds-config",
  "type": "command",
  "summary": "buymenu opens or closes the buy menu; it is bound to B by default.",
  "requiresCheats": false
 },
 {
  "name": "player_ping",
  "slug": "player-ping",
  "category": "binds-config",
  "type": "command",
  "summary": "player_ping marks a spot for teammates in CS2. Use bind mouse3 player_ping to restore the default ping or replace mouse3 with another key.",
  "requiresCheats": false
 },
 {
  "name": "+radialradio",
  "slug": "plus-radialradio",
  "category": "binds-config",
  "type": "command",
  "summary": "+radialradio opens the radial chat wheel while the key is held; it is bound to C by default.",
  "requiresCheats": false
 },
 {
  "name": "say",
  "slug": "say",
  "category": "binds-config",
  "type": "command",
  "summary": "say sends a text chat message to everyone in the match; say_team sends it to your team only.",
  "requiresCheats": false
 },
 {
  "name": "sv_cheats",
  "slug": "sv-cheats",
  "category": "practice",
  "type": "cvar",
  "summary": "sv_cheats 1 unlocks cheat-protected commands such as noclip and god on a server you control; it is off by default and cannot be enabled in matchmaking.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "noclip",
  "slug": "noclip",
  "category": "practice",
  "type": "command",
  "summary": "noclip toggles free flight through walls and floors on a server with sv_cheats 1; an optional 0 or 1 forces it off or on.",
  "requiresCheats": true
 },
 {
  "name": "god",
  "slug": "god",
  "category": "practice",
  "type": "command",
  "summary": "god makes you invulnerable on a server with sv_cheats 1; it toggles by default, and 0 or 1 forces it off or on.",
  "requiresCheats": true
 },
 {
  "name": "sv_infinite_ammo",
  "slug": "sv-infinite-ammo",
  "category": "practice",
  "type": "cvar",
  "summary": "sv_infinite_ammo gives unlimited ammunition and grenades on a server with sv_cheats 1; 1 removes reloading and 2 keeps reloads but gives endless reserve ammo.",
  "defaultValue": "0",
  "requiresCheats": true
 },
 {
  "name": "sv_showimpacts",
  "slug": "sv-showimpacts",
  "category": "practice",
  "type": "cvar",
  "summary": "sv_showimpacts draws coloured markers where your bullets hit: red for what your client predicted and blue for what the server registered.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "sv_grenade_trajectory_prac_pipreview",
  "slug": "sv-grenade-trajectory-prac-pipreview",
  "category": "practice",
  "type": "cvar",
  "summary": "sv_grenade_trajectory_prac_pipreview shows a picture-in-picture camera of where your grenade will land while you hold it; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "sv_grenade_trajectory_prac_trailtime",
  "slug": "sv-grenade-trajectory-prac-trailtime",
  "category": "practice",
  "type": "cvar",
  "summary": "sv_grenade_trajectory_prac_trailtime draws the flight path of thrown grenades and keeps it visible for up to 8 seconds; 0 (default) turns it off.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "sv_rethrow_last_grenade",
  "slug": "sv-rethrow-last-grenade",
  "category": "practice",
  "type": "command",
  "summary": "sv_rethrow_last_grenade throws the most recent grenade again with exactly the same trajectory, on a server with sv_cheats 1.",
  "requiresCheats": true
 },
 {
  "name": "host_timescale",
  "slug": "host-timescale",
  "category": "practice",
  "type": "cvar",
  "summary": "host_timescale changes the speed of the whole game on a server with sv_cheats 1; 1 is normal, 0.5 is half speed and 2 is double.",
  "defaultValue": "1",
  "requiresCheats": true
 },
 {
  "name": "cl_showpos",
  "slug": "cl-showpos",
  "category": "practice",
  "type": "cvar",
  "summary": "cl_showpos displays your position, view angles and velocity at the top of the screen; in the current build it is cheat-protected and needs sv_cheats 1.",
  "defaultValue": "0",
  "requiresCheats": true
 },
 {
  "name": "getpos",
  "slug": "getpos",
  "category": "practice",
  "type": "command",
  "summary": "getpos prints your exact position and view angles to the console as ready-to-use setpos and setang commands; it needs sv_cheats 1.",
  "requiresCheats": true
 },
 {
  "name": "setpos",
  "slug": "setpos",
  "category": "practice",
  "type": "command",
  "summary": "setpos teleports you to the given map coordinates on a server with sv_cheats 1.",
  "requiresCheats": true
 },
 {
  "name": "mp_warmup_end",
  "slug": "mp-warmup-end",
  "category": "practice",
  "type": "command",
  "summary": "mp_warmup_end ends the warmup period immediately and starts the match.",
  "requiresCheats": false
 },
 {
  "name": "mp_warmup_pausetimer",
  "slug": "mp-warmup-pausetimer",
  "category": "practice",
  "type": "cvar",
  "summary": "mp_warmup_pausetimer 1 freezes the warmup countdown so warmup lasts indefinitely; 0 (default) lets the timer run.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "mp_restartgame",
  "slug": "mp-restartgame",
  "category": "practice",
  "type": "cvar",
  "summary": "mp_restartgame restarts the match after the number of seconds you give it, resetting scores and money.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "mp_buy_anywhere",
  "slug": "mp-buy-anywhere",
  "category": "practice",
  "type": "cvar",
  "summary": "mp_buy_anywhere lets players open the buy menu anywhere on the map instead of only in buy zones: 1 for both teams, 2 for Terrorists, 3 for Counter-Terrorists.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "playdemo",
  "slug": "playdemo",
  "category": "demo-spectating",
  "type": "command",
  "summary": "playdemo plays a recorded .dem file; optional start, end and timescale options control which part plays and how fast.",
  "requiresCheats": false
 },
 {
  "name": "demoui",
  "slug": "demoui",
  "category": "demo-spectating",
  "type": "command",
  "summary": "demoui shows or hides the demo playback panel with its timeline, pause and speed controls.",
  "requiresCheats": false
 },
 {
  "name": "demo_togglepause",
  "slug": "demo-togglepause",
  "category": "demo-spectating",
  "type": "command",
  "summary": "demo_togglepause pauses demo playback if it is running and resumes it if it is paused.",
  "requiresCheats": false
 },
 {
  "name": "demo_timescale",
  "slug": "demo-timescale",
  "category": "demo-spectating",
  "type": "command",
  "summary": "demo_timescale sets demo playback speed: 1 is normal, values below 1 are slow motion and values above 1 fast-forward.",
  "requiresCheats": false
 },
 {
  "name": "demo_gototick",
  "slug": "demo-gototick",
  "category": "demo-spectating",
  "type": "command",
  "summary": "demo_gototick jumps demo playback to the tick number you give it.",
  "requiresCheats": false
 },
 {
  "name": "cl_demo_predict",
  "slug": "cl-demo-predict",
  "category": "demo-spectating",
  "type": "cvar",
  "summary": "cl_demo_predict controls TrueView demo playback, which re-runs client prediction to show what the recorded player saw more accurately: 0 off, 1 when versions match (default), 2 always.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "spec_show_xray",
  "slug": "spec-show-xray",
  "category": "demo-spectating",
  "type": "cvar",
  "summary": "spec_show_xray 1 shows player outlines and names through walls while you are spectating or watching a demo; 0 hides them.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "spec_player",
  "slug": "spec-player",
  "category": "demo-spectating",
  "type": "command",
  "summary": "spec_player switches your spectator view to a specific player, chosen by name or slot number.",
  "requiresCheats": false
 },
 {
  "name": "spec_goto",
  "slug": "spec-goto",
  "category": "demo-spectating",
  "type": "command",
  "summary": "spec_goto moves the free spectator camera to exact map coordinates and view angles.",
  "requiresCheats": false
 },
 {
  "name": "tv_delay",
  "slug": "tv-delay",
  "category": "demo-spectating",
  "type": "cvar",
  "summary": "tv_delay sets how many seconds CSTV broadcasts lag behind the live match, from 0 to 960; the code default is 120.",
  "defaultValue": "120",
  "requiresCheats": false
 },
 {
  "name": "bot_add",
  "slug": "bot-add",
  "category": "bots",
  "type": "command",
  "summary": "bot_add adds one bot to the server; optional arguments choose its team, difficulty and name.",
  "requiresCheats": false
 },
 {
  "name": "bot_add_t",
  "slug": "bot-add-t",
  "category": "bots",
  "type": "command",
  "summary": "bot_add_t adds one bot to the Terrorist team.",
  "requiresCheats": false
 },
 {
  "name": "bot_add_ct",
  "slug": "bot-add-ct",
  "category": "bots",
  "type": "command",
  "summary": "bot_add_ct adds one bot to the Counter-Terrorist team.",
  "requiresCheats": false
 },
 {
  "name": "bot_kick",
  "slug": "bot-kick",
  "category": "bots",
  "type": "command",
  "summary": "bot_kick removes bots from the server: all of them by default, or only those matching a team, difficulty or name.",
  "requiresCheats": false
 },
 {
  "name": "bot_quota",
  "slug": "bot-quota",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_quota sets how many bots the server tries to keep in the game; how the number is interpreted depends on bot_quota_mode.",
  "defaultValue": "10",
  "requiresCheats": false
 },
 {
  "name": "bot_quota_mode",
  "slug": "bot-quota-mode",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_quota_mode decides how bot_quota is applied: normal (a fixed number of bots), fill (bots top up to a player total) or match (a bots-per-human ratio).",
  "defaultValue": "normal",
  "requiresCheats": false
 },
 {
  "name": "bot_difficulty",
  "slug": "bot-difficulty",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_difficulty sets the skill of bots that join from then on: 0 easy, 1 normal, 2 hard, 3 expert.",
  "defaultValue": "1",
  "requiresCheats": false
 },
 {
  "name": "bot_stop",
  "slug": "bot-stop",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_stop 1 freezes all bots where they stand on a server with sv_cheats 1; 0 lets them move again.",
  "defaultValue": "0",
  "requiresCheats": true
 },
 {
  "name": "bot_mimic",
  "slug": "bot-mimic",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_mimic 1 copies the inputs of player 1, usually the host. Use sv_cheats 1 on a private CS2 practice server and bot_mimic 0 to stop.",
  "defaultValue": "0",
  "requiresCheats": true
 },
 {
  "name": "bot_crouch",
  "slug": "bot-crouch",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_crouch 1 forces all bots to crouch on a server with sv_cheats 1; 0 lets them stand.",
  "defaultValue": "false",
  "requiresCheats": true
 },
 {
  "name": "bot_dont_shoot",
  "slug": "bot-dont-shoot",
  "category": "bots",
  "type": "cvar",
  "summary": "bot_dont_shoot 1 stops bots from firing their weapons while still letting them move, on a server with sv_cheats 1.",
  "defaultValue": "false",
  "requiresCheats": true
 },
 {
  "name": "mp_roundtime",
  "slug": "mp-roundtime",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_roundtime sets the length of a round in minutes, from 0.1 to 60; the code default is 5 and Valve's competitive config uses 1.92.",
  "defaultValue": "5",
  "requiresCheats": false
 },
 {
  "name": "mp_freezetime",
  "slug": "mp-freezetime",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_freezetime sets how many seconds players are held in place at the start of each round; the code default is 6 and competitive uses 15.",
  "defaultValue": "6",
  "requiresCheats": false
 },
 {
  "name": "mp_buytime",
  "slug": "mp-buytime",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_buytime sets how many seconds after the round starts players can still buy; the code default is 90 and competitive uses 20.",
  "defaultValue": "90",
  "requiresCheats": false
 },
 {
  "name": "mp_startmoney",
  "slug": "mp-startmoney",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_startmoney sets how much money each player has when the match or half starts; the default, also used in competitive, is 800.",
  "defaultValue": "800",
  "requiresCheats": false
 },
 {
  "name": "mp_maxrounds",
  "slug": "mp-maxrounds",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_maxrounds sets the maximum number of rounds in a match; Valve's competitive config uses 24, which gives 12-round halves and a win at 13.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "mp_c4timer",
  "slug": "mp-c4timer",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_c4timer sets how many seconds a planted bomb takes to explode; the default is 40 and the minimum is 10.",
  "defaultValue": "40",
  "requiresCheats": false
 },
 {
  "name": "mp_friendlyfire",
  "slug": "mp-friendlyfire",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_friendlyfire 1 allows teammates to damage each other; the code default is off, and Valve's competitive config turns it on.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "mp_autoteambalance",
  "slug": "mp-autoteambalance",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_autoteambalance moves players between teams automatically to keep the sides even; set it to 0 to stop that.",
  "defaultValue": "true",
  "requiresCheats": false
 },
 {
  "name": "mp_free_armor",
  "slug": "mp-free-armor",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_free_armor gives every player armour automatically at spawn: 1 for kevlar, 2 for kevlar and helmet, 0 (default) for none.",
  "defaultValue": "0",
  "requiresCheats": false
 },
 {
  "name": "mp_respawn_on_death_ct",
  "slug": "mp-respawn-on-death-ct",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_respawn_on_death_ct 1 makes Counter-Terrorists respawn after dying instead of waiting for the next round; mp_respawn_on_death_t does the same for Terrorists.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "mp_ignore_round_win_conditions",
  "slug": "mp-ignore-round-win-conditions",
  "category": "server-rules",
  "type": "cvar",
  "summary": "mp_ignore_round_win_conditions 1 stops rounds from ending when a team is eliminated, the timer runs out or the bomb goes off; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "ammo_grenade_limit_total",
  "slug": "ammo-grenade-limit-total",
  "category": "server-rules",
  "type": "cvar",
  "summary": "ammo_grenade_limit_total sets how many grenades a player may carry in total; the code default is 3 and Valve's competitive config uses 4.",
  "defaultValue": "3",
  "requiresCheats": false
 },
 {
  "name": "mp_pause_match",
  "slug": "mp-pause-match",
  "category": "server-rules",
  "type": "command",
  "summary": "mp_pause_match pauses the match at the next freeze time; mp_unpause_match resumes it.",
  "requiresCheats": false
 },
 {
  "name": "sv_enablebunnyhopping",
  "slug": "sv-enablebunnyhopping",
  "category": "server-rules",
  "type": "cvar",
  "summary": "sv_enablebunnyhopping 1 removes the speed cap applied to jumps, so chained hops can keep building speed; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "sv_autobunnyhopping",
  "slug": "sv-autobunnyhopping",
  "category": "server-rules",
  "type": "cvar",
  "summary": "sv_autobunnyhopping 1 makes players jump again automatically on landing for as long as the jump key is held; it is off by default.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "sv_legacy_jump",
  "slug": "sv-legacy-jump",
  "category": "server-rules",
  "type": "cvar",
  "summary": "sv_legacy_jump 1 restores the pre-2026 jump behaviour on a private server; the default uses the jump code introduced in January 2026.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "map",
  "slug": "map",
  "category": "server-rules",
  "type": "command",
  "summary": "map loads a map and starts a local server on it, for example map de_mirage.",
  "requiresCheats": false
 },
 {
  "name": "con_enable",
  "slug": "con-enable",
  "category": "misc",
  "type": "cvar",
  "summary": "con_enable 1 allows the developer console to be opened; it is off by default and matches the Enable Developer Console option in the game settings.",
  "defaultValue": "false",
  "requiresCheats": false
 },
 {
  "name": "toggleconsole",
  "slug": "toggleconsole",
  "category": "misc",
  "type": "command",
  "summary": "toggleconsole opens the developer console if it is closed and closes it if it is open; it is bound to the ` (grave/tilde) key by default.",
  "requiresCheats": false
 },
 {
  "name": "find",
  "slug": "find",
  "category": "misc",
  "type": "command",
  "summary": "find searches every console command and variable for the text you give it, looking in both names and descriptions.",
  "requiresCheats": false
 },
 {
  "name": "help",
  "slug": "help",
  "category": "misc",
  "type": "command",
  "summary": "help prints the built-in description of a single console command or variable.",
  "requiresCheats": false
 },
 {
  "name": "quit",
  "slug": "quit",
  "category": "misc",
  "type": "command",
  "summary": "quit closes Counter-Strike 2 immediately and returns you to the desktop.",
  "requiresCheats": false
 },
 {
  "name": "disconnect",
  "slug": "disconnect",
  "category": "misc",
  "type": "command",
  "summary": "disconnect leaves the current server and returns you to the main menu.",
  "requiresCheats": false
 },
 {
  "name": "connect",
  "slug": "connect",
  "category": "misc",
  "type": "command",
  "summary": "connect joins a server by its IP address or hostname, with an optional port.",
  "requiresCheats": false
 }
];

export const COMMAND_INDEX_CATEGORIES: CategoryOption[] = [
 {
  "id": "crosshair",
  "label": "Crosshair"
 },
 {
  "id": "viewmodel",
  "label": "Viewmodel"
 },
 {
  "id": "hud-radar",
  "label": "HUD & radar"
 },
 {
  "id": "mouse-input",
  "label": "Mouse & input"
 },
 {
  "id": "audio",
  "label": "Audio"
 },
 {
  "id": "network-performance",
  "label": "Network & performance"
 },
 {
  "id": "binds-config",
  "label": "Binds & config"
 },
 {
  "id": "practice",
  "label": "Practice & server (sv_cheats)"
 },
 {
  "id": "demo-spectating",
  "label": "Demo & spectating"
 },
 {
  "id": "bots",
  "label": "Bots"
 },
 {
  "id": "server-rules",
  "label": "Gameplay & server rules"
 },
 {
  "id": "misc",
  "label": "Misc"
 }
];
