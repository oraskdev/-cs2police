/**
 * Original 24×24 line/duotone glyphs for every tool and department. Drawn for CS2Police: no brand, game or
 * platform logos. Pure data (no JSX) so tests can check coverage without a renderer.
 *
 * Each glyph is a list of shapes in a compact form:
 *   "p:<path d>"            stroked path
 *   "c:<cx> <cy> <r>"       stroked circle
 *   "r:<x> <y> <w> <h> <rx>" stroked rounded rect
 *   "e:<cx> <cy> <rx> <ry>" stroked ellipse
 * Prefixes: "~" = duotone tint fill (no stroke), "*" = solid fill (no stroke), "-" = dashed stroke.
 * Everything paints with currentColor, so the department colour comes from CSS.
 */
import type { DepartmentSlug } from "@/tools/types";

export type Glyph = readonly string[];

// Small shared pieces.
const CROSSHAIR_BADGE = ["c:17.5 17.5 3.5", "p:M17.5 12.5v2M17.5 20.5v2M12.5 17.5h2M20.5 17.5h2", "*c:17.5 17.5 .9"];
const MONITOR = ["r:3 4 18 12 1.5", "p:M9 20h6M12 16v4"];
const DOC = ["p:M6 3h8l4 4v14H6z", "p:M14 3v4h4"];

export const TOOL_GLYPHS: Record<string, Glyph> = {
  // Player & Steam
  "report-cs2-player": ["~p:M6 4h11l-2.5 4L17 12H6z", "p:M6 21V3.5", "p:M6 4h11l-2.5 4L17 12H6"],
  "steam-profile-checker": ["~r:3 5 18 14 2", "r:3 5 18 14 2", "c:8.5 10.5 2", "p:M5.5 16c.6-1.5 1.7-2.3 3-2.3s2.4.8 3 2.3", "p:M14 12l1.6 1.6 3-3.2"],
  "vac-ban-checker": ["~p:M12 3l7 3v5c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V6z", "p:M12 3l7 3v5c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V6z", "c:12 11.5 3.2", "p:M9.8 13.7l4.4-4.4"],
  "steam-game-ban-checker": ["~p:M7 10h8a4 4 0 0 1 4 4v1a2.5 2.5 0 0 1-4.4 1.6L13.5 15h-5l-1.1 1.6A2.5 2.5 0 0 1 3 15v-1a4 4 0 0 1 4-4z", "p:M7 10h8a4 4 0 0 1 4 4v1a2.5 2.5 0 0 1-4.4 1.6L13.5 15h-5l-1.1 1.6A2.5 2.5 0 0 1 3 15v-1a4 4 0 0 1 4-4z", "p:M7 11.75v2.5M5.75 13h2.5", "c:18 5.5 3", "p:M15.9 7.6l4.2-4.2"],
  "steamid-converter": ["~r:3 4 8 6 1.5", "r:3 4 8 6 1.5", "r:13 14 8 6 1.5", "p:M11 7h5a3 3 0 0 1 3 3v1.5", "p:M17.3 9.8L19 11.5l1.7-1.7", "p:M13 17H8a3 3 0 0 1-3-3v-1.5", "p:M3.3 14.2L5 12.5l1.7 1.7"],
  "steamid-finder": ["~c:10.5 10.5 6.5", "c:10.5 10.5 6.5", "p:M15.3 15.3L21 21", "p:M9.5 7.5l-1 6M12.5 7.5l-1 6M7.5 9.5h5.5M7 11.5h5.5"],
  "steam-vanity-url-resolver": ["p:M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1", "p:M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"],
  "cs2-ban-tracker": ["~p:M4 20V15l3 0 3-4 3 2 5-6v13z", "p:M4 4v16h16", "p:M7 15l3-4 3 2 5-6", "*c:18 7 1.6"],
  "faceit-profile-finder": ["c:10 8 3.5", "p:M3.5 20c.8-3.6 3.3-5.5 6.5-5.5 1 0 2 .2 2.8.6", "~c:17 16 2.8", "c:17 16 2.8", "p:M19 18l2.5 2.5"],
  "faceit-stats": ["p:M3.5 20.5h17", "r:5.5 12 3 8 .8", "~r:10.5 8 3 12 .8", "r:10.5 8 3 12 .8", "r:15.5 4 3 16 .8"],

  // Pro Zone
  "patch-tracker": ["r:1.5 8.5 21 7 3.5 rotate", "~r:8.5 8.5 7 7 0 rotate", "*c:10.6 12 .8", "*c:13.4 12 .8", "*c:12 10.6 .8", "*c:12 13.4 .8"],
  status: ["~r:4 4 16 6 1.5", "r:4 4 16 6 1.5", "r:4 14 16 6 1.5", "*c:8 7 1.1", "*c:8 17 1.1", "p:M12 7h4.5M12 17h4.5"],
  "cs2-player-count": ["~c:9 8 3", "c:9 8 3", "p:M3.5 19.5c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6", "c:17 9 2.3", "p:M16.3 14.2c2.1 0 3.6 1.3 4.2 3.8"],
  "cs2-tournament-calendar": ["~p:M8 4h8v5a4 4 0 0 1-8 0z", "p:M8 4h8v5a4 4 0 0 1-8 0z", "p:M8 6H5.5a2.5 2.5 0 0 0 2.6 4.4M16 6h2.5a2.5 2.5 0 0 1-2.6 4.4", "p:M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z"],

  // Skin Intelligence
  "cs2-inventory-value": ["~e:12 6 7 2.5", "e:12 6 7 2.5", "p:M5 6v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6", "p:M5 10v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4", "p:M5 14v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4"],
  "cs2-inventory-lookup": ["~p:M4 7.5l8 4.5 8-4.5-8-4z", "p:M4 7.5l8-4 8 4v9l-8 4.5-8-4.5z", "p:M4 7.5l8 4.5 8-4.5M12 12v9"],
  "cs2-skin-price-comparison": ["p:M12 4v16M7.5 20.5h9M5 7h14", "~p:M2.5 13h5a2.5 2.5 0 0 1-5 0z", "p:M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z", "~p:M16.5 13h5a2.5 2.5 0 0 1-5 0z", "p:M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"],
  "cs2-float-calculator": ["r:3 9.5 18 5 2.5", "~r:3 9.5 8 5 2.5", "p:M11 7v10", "p:M9.3 4.5h3.4L11 6.8z", "p:M3.5 19v1.5M12 19v1.5M20.5 19v1.5"],

  // Performance Lab
  "cs2-economy-calculator": ["r:2.5 6.5 19 11 2", "~c:12 12 2.8", "c:12 12 2.8", "p:M6 9.5v5M18 9.5v5"],
  "cs2-buy-round-planner": ["r:5 4.5 14 16.5 2", "~r:9 3 6 3 1", "r:9 3 6 3 1", "p:M8.5 11l1.5 1.5 2.5-3M8.5 16.5l1.5 1.5 2.5-3M14.5 11.5h2M14.5 17h2"],
  "cs2-round-timers": ["p:M7 3h10M7 21h10", "p:M8 3c0 4 4 5.5 4 9s-4 5-4 9M16 3c0 4-4 5.5-4 9s4 5 4 9", "~p:M9 20.5h6L12 16.5z"],
  "cs2-demo-metadata-parser": ["~r:8 3 8 18 0", "r:4 3 16 18 2", "p:M8 3v18M16 3v18", "p:M4 7.5h4M4 12h4M4 16.5h4M16 7.5h4M16 12h4M16 16.5h4", "p:M12 11v5", "*c:12 8.2 .9"],
  "cs2-demo-bookmarks": ["~p:M7 3h10v18l-5-4-5 4z", "p:M7 3h10v18l-5-4-5 4z", "p:M10.5 7v5l4-2.5z"],
  "cs2-gameplay-review": ["~p:M5 4h11a2 2 0 0 1 2 2v10H7a2 2 0 0 0-2 2z", "p:M5 18V6a2 2 0 0 1 2-2h11v16H7a2 2 0 0 1-2-2 2 2 0 0 1 2-2h11", "p:M9 8h5.5M9 11h3.5"],
  "aim-accuracy-tracker": ["~c:10 14 6.5", "c:10 14 6.5", "c:10 14 3", "*c:10 14 .9", "p:M13.5 10.5L20 4M15.5 4H20v4.5"],

  // Aim Academy
  "reaction-time-test": ["~p:M13 2.5L5 13.5h6l-1 8 8-11h-6z", "p:M13 2.5L5 13.5h6l-1 8 8-11h-6z"],
  "cs2-aim-trainer": ["c:12 12 8.5", "~c:12 12 5", "c:12 12 5", "*c:12 12 1.6", "p:M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"],

  // Config Studio
  "cs2-sensitivity-converter": ["~r:8 2.5 8 13 4", "r:8 2.5 8 13 4", "p:M12 2.5v4", "p:M4.5 20h15M7 17.8L4.5 20 7 22.2M17 17.8l2.5 2.2-2.5 2.2"],
  "edpi-calculator": ["r:5 3 14 18 2", "~r:8 6 8 3.5 .8", "r:8 6 8 3.5 .8", "*c:9 13 .95", "*c:12 13 .95", "*c:15 13 .95", "*c:9 17 .95", "*c:12 17 .95", "*c:15 17 .95"],
  "cm-360-calculator": ["p:M20 12a8 8 0 1 1-2.3-5.6", "p:M20 4v4h-4", "~r:7 10.5 10 3 .6", "p:M7.5 12h9M9.5 10.5v3M12 10v4M14.5 10.5v3"],
  "valorant-to-cs2-sensitivity": ["~p:M8.5 2.5l5 5-5 5-5-5z", "p:M8.5 2.5l5 5-5 5-5-5z", ...CROSSHAIR_BADGE],
  "fortnite-to-cs2-sensitivity": ["~p:M2.5 13.5V11H6V7.5h3.5V4H13v9.5z", "p:M2.5 13.5V11H6V7.5h3.5V4H13v9.5z", ...CROSSHAIR_BADGE],
  "pubg-to-cs2-sensitivity": ["~p:M2.5 8.5a6 6 0 0 1 12 0z", "p:M2.5 8.5a6 6 0 0 1 12 0z", "p:M2.5 8.5l6 5.5 6-5.5M8.5 8.5V14", ...CROSSHAIR_BADGE],
  "overwatch-to-cs2-sensitivity": ["~p:M8.5 2l5.2 3v6l-5.2 3-5.2-3V5z", "p:M8.5 2l5.2 3v6l-5.2 3-5.2-3V5z", "p:M8.5 5.5v5", ...CROSSHAIR_BADGE],
  "apex-to-cs2-sensitivity": ["~p:M2 13.5l4-6.5 2 3 2.5-6.5 4 10z", "p:M2 13.5l4-6.5 2 3 2.5-6.5 4 10z", ...CROSSHAIR_BADGE],
  "cs2-zoom-sensitivity-calculator": ["~c:12 12 8.5", "c:12 12 8.5", "p:M12 3.5v5.5M12 15v5.5M3.5 12H9M15 12h5.5", "*c:12 12 1"],
  "cs2-crosshair-generator": ["p:M12 3v6M12 15v6M3 12h6M15 12h6", "*c:12 12 1.3", "~r:10 10 4 4 1"],
  "cs2-crosshair-code-decoder": ["p:M7 6.5L2.5 12 7 17.5M17 6.5l4.5 5.5-4.5 5.5", "p:M12 8v2.5M12 13.5V16M8 12h2.5M13.5 12H16"],
  "cs2-viewmodel-generator": ["p:M2.5 6.5V2.5h4M21.5 6.5V2.5h-4", "~r:5 9.5 16 3.8 .8", "r:5 9.5 16 3.8 .8", "p:M15.5 13.3h5l-.6 7.2h-3.6z", "p:M15.5 13.3v2a1.6 1.6 0 0 1-1.6 1.6h-1.4", "p:M7.5 9.5V8"],
  "cs2-autoexec-generator": [...DOC, "~p:M10 11v6.5l5-3.25z", "p:M10 11v6.5l5-3.25z"],
  "cs2-keybind-generator": ["~r:2.5 6 19 12 2", "r:2.5 6 19 12 2", "*c:6.5 10 .9", "*c:9.5 10 .9", "*c:12.5 10 .9", "*c:15.5 10 .9", "*c:18 10 .9", "p:M8 14.5h8"],
  "cs2-buy-binds-generator": ["~p:M7 7h12.5l-2 7.5H8.4z", "p:M3 4h2.6l2.2 10.5h9.7l2-7.5H6.5", "c:9 19 1.5", "c:16.5 19 1.5"],
  "cs2-launch-options": ["~p:M12 2.5c3 2 4.5 5.5 4.5 9.5L14 16h-4l-2.5-4c0-4 1.5-7.5 4.5-9.5z", "p:M12 2.5c3 2 4.5 5.5 4.5 9.5L14 16h-4l-2.5-4c0-4 1.5-7.5 4.5-9.5z", "c:12 9 1.6", "p:M7.6 12.5L5 14.5l1 3 3.2-1.6M16.4 12.5l2.6 2-1 3-3.2-1.6M10.5 19l1.5 2.5 1.5-2.5"],
  "cs2-radar-settings": ["c:12 12 8.5", "c:12 12 4.5", "~p:M12 12V3.5A8.5 8.5 0 0 1 18 6z", "p:M12 12l6-6", "*c:15.5 15 1.1"],
  "cs2-config-diff": ["r:3 4 8 16 1.5", "~r:13 4 8 16 1.5", "r:13 4 8 16 1.5", "p:M5.5 9h3M15.5 9h3M17 7.5v3", "p:M5.5 13h3M15.5 13h3M5.5 16h2M15.5 16h2"],
  "cs2-console-commands": ["~r:3 4 18 16 2", "r:3 4 18 16 2", "p:M7 9l3 3-3 3M12.5 15H17"],

  // Hardware Lab
  "mouse-dpi-converter": ["~r:9 3 10 17 5", "r:9 3 10 17 5", "p:M14 3v5", "p:M2.5 9h3.5M2 12h4.5M2.5 15h3.5"],
  "cs2-resolution-calculator": [...MONITOR, "~r:3 4 18 12 1.5", "p:M8 13.5l8-7M12.8 6.5H16v3.2M8 10.3v3.2h3.2"],
  "cs2-stretched-resolution-calculator": [...MONITOR, "~r:3 4 18 12 1.5", "p:M6.5 10h11M8.5 8l-2 2 2 2M15.5 8l2 2-2 2"],
  "cs2-frame-time-calculator": ["~c:12 13.5 7.5", "c:12 13.5 7.5", "p:M12 13.5V9.5M12 13.5l2.8 1.8", "p:M10 2.5h4M12 2.5V6M18.5 6.5L20 5"],
  "cs2-fps-optimizer": ["~p:M4.6 17.5a8.5 8.5 0 1 1 14.8 0z", "p:M4.6 17.5a8.5 8.5 0 1 1 14.8 0", "p:M12 14.5l4-5", "c:12 14.5 1.6", "p:M6.5 12.5l1.2.5M12 6.5V8M17.5 12.5l-1.2.5"],
  "cs2-hardware-settings-advisor": ["r:6 6 12 12 1.5", "~r:9.5 9.5 5 5 .8", "r:9.5 9.5 5 5 .8", "p:M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"],
  "cs2-audio-settings": ["p:M4 15.5V12a8 8 0 0 1 16 0v3.5", "~r:3 14 4.5 6.5 1.5", "r:3 14 4.5 6.5 1.5", "~r:16.5 14 4.5 6.5 1.5", "r:16.5 14 4.5 6.5 1.5"],
  "cs2-error-code-finder": ["~p:M12 3.5L21.5 20h-19z", "p:M12 3.5L21.5 20h-19z", "p:M12 10v4.5", "*c:12 17.3 1"],

  // Map Academy
  "cs2-map-callouts": ["~p:M8.5 4l7 2.5v13l-7-2.5z", "p:M3 6.5L8.5 4l7 2.5L21 4v13l-5.5 2.5-7-2.5L3 19.5z", "p:M8.5 4v13M15.5 6.5v13"],
  "cs2-callout-trainer": ["~p:M4 4.5h16v11.5h-8l-4 4V16H4z", "p:M4 4.5h16v11.5h-8l-4 4V16H4z", "p:M12 7a2.5 2.5 0 0 0-2.5 2.5c0 2 2.5 4 2.5 4s2.5-2 2.5-4A2.5 2.5 0 0 0 12 7z"],
  "cs2-practice-config-generator": ["~c:7.5 16.5 4", "c:7.5 16.5 4", "p:M7.5 12.5V10.8h3.2M10.7 10.8l1.3-1.3", "-p:M11.5 8.5C13.5 4 18 3 21 5.5"],
};

export const DEPARTMENT_GLYPHS: Record<DepartmentSlug, Glyph> = {
  "player-steam": ["~r:3 5 18 14 2", "r:3 5 18 14 2", "c:9 11 2.3", "p:M5.5 16.5c.7-1.7 2-2.6 3.5-2.6s2.8.9 3.5 2.6", "p:M14.5 10h4M14.5 13h3"],
  "aim-academy": ["c:12 12 8", "~c:12 12 8", "p:M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5", "*c:12 12 1.5"],
  "skin-intelligence": ["~p:M6.5 4h11l4 5.5L12 21 2.5 9.5z", "p:M6.5 4h11l4 5.5L12 21 2.5 9.5z", "p:M2.5 9.5h19M9 4l-1.5 5.5L12 21l4.5-11.5L15 4"],
  "performance-lab": ["~p:M9.5 3h5v5.5l5 9a2 2 0 0 1-1.8 3H6.3a2 2 0 0 1-1.8-3l5-9z", "p:M9.5 3h5M10 3v5.5l-5.5 9a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 8.5V3", "p:M7 14.5h10"],
  "config-studio": ["p:M4 6h16M4 12h16M4 18h16", "~c:9 6 2.2", "c:9 6 2.2", "~c:15.5 12 2.2", "c:15.5 12 2.2", "~c:7 18 2.2", "c:7 18 2.2"],
  "map-academy": ["c:12 12 8.5", "~p:M15.5 8.5l-2 5-5 2 2-5z", "p:M15.5 8.5l-2 5-5 2 2-5z", "*c:12 12 .9"],
  "hardware-lab": ["r:2 6.5 17.5 10 1.5", "p:M19.5 9h2.5M19.5 12.5h2.5", "~c:7 11.5 2.6", "c:7 11.5 2.6", "~c:14 11.5 2.6", "c:14 11.5 2.6", "p:M5 16.5v2.5M8.5 16.5v2.5M12 16.5v2.5"],
  "pro-zone": ["p:M8 2.5l2.5 6.2M16 2.5l-2.5 6.2", "~c:12 15 6", "c:12 15 6", "p:M12 11.5l1.1 2.2 2.4.35-1.75 1.7.4 2.4L12 17l-2.15 1.15.4-2.4-1.75-1.7 2.4-.35z"],
};
