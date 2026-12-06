/**
 * CS2 console command reference: shared types, category metadata and the `define()` helper used by the
 * per-category data files. Every entry was checked against the SteamDatabase GameTracking-CS2 dump of the
 * live build (PatchVersion 1.42.0.1, VersionDate Nov 30 2026). Defaults, ranges and the cheat flag come from
 * that dump; nothing is carried over from CS:GO on trust.
 */

export const COMMANDS_UPDATED = "2026-12-06";
/** Build the dataset was verified against (game/csgo/steam.inf in GameTracking-CS2). */
export const VERIFIED_BUILD = { patch: "1.42.0.1", date: "2026-11-30" };

export type CommandCategory =
  | "crosshair"
  | "viewmodel"
  | "hud-radar"
  | "mouse-input"
  | "audio"
  | "network-performance"
  | "binds-config"
  | "practice"
  | "demo-spectating"
  | "bots"
  | "server-rules"
  | "misc";

export type CommandType = "cvar" | "command";

export type CommandExample = { code: string; note: string };

export type CommandEntry = {
  /** Exact console name, e.g. "cl_crosshairstyle" or "+jump". */
  name: string;
  /** URL slug, lowercase a-z 0-9 and hyphens. */
  slug: string;
  category: CommandCategory;
  /** cvar = stores a value; command = performs an action. */
  type: CommandType;
  /** Default in the verified build. Omitted when the game does not expose one. */
  defaultValue?: string;
  /** Verified range or accepted values. */
  valueRange?: string;
  /** True when the game flags it as cheat-protected (needs sv_cheats 1). */
  requiresCheats: boolean;
  /** client = your own setting; server = only takes effect when you host or administer the server. */
  scope: "client" | "server";
  /** Usage line shown in the syntax block. */
  syntax: string;
  /** One sentence, answer first. */
  summary: string;
  /** 2-4 original paragraphs. */
  details: string[];
  examples: CommandExample[];
  /** Slugs of related commands. */
  related: string[];
  /** URLs the entry was verified against. */
  sources: string[];
  updated: string;
};

export const CHEATS_LABEL = "Requires sv_cheats 1 (private/practice servers only)";

/* ---------- sources ---------- */

const GT = "https://github.com/SteamDatabase/GameTracking-CS2/blob/master";
export const SRC = {
  convars: `${GT}/DumpSource2/convars.txt`,
  commands: `${GT}/DumpSource2/commands.txt`,
  defaultKeys: `${GT}/game/csgo/cfg/user_keys_default.vcfg`,
  competitiveCfg: `${GT}/game/csgo/cfg/gamemode_competitive.cfg`,
  /** Official Counter-Strike 2 release notes entry on Steam, by announcement id. */
  note: (gid: string) => `https://store.steampowered.com/news/app/730/view/${gid}`,
} as const;

/** Official release notes referenced by more than one entry. */
export const NOTES = {
  crosshair2026a: SRC.note("674006995886407685"), // 2026-09-22 crosshair system rebuilt
  crosshair2026b: SRC.note("674006995886408819"), // 2026-09-23 pixel units, half outline, static square
  crosshair2026c: SRC.note("675133527946166402"), // 2026-09-30 outline colour, grenade crosshair in freeze time
  multiBinds: SRC.note("6500469346429581891"), // 2024-08-19 multi-action binds ignored
  multiBindsBlog: SRC.note("6500469346429600836"), // 2024-08-19 explanation
  telemetry: SRC.note("6856237235656946987"), // 2024-02-16 cq_netgraph deleted, spectator commands
  interp: SRC.note("4064004735507957799"), // 2024-02-08 cl_interp read-only
  ticktiming: SRC.note("4064004264605234735"), // 2024-02-07 cl_ticktiming
  fpsSliders: SRC.note("4257672198473442891"), // 2024-06-25 fps_max sliders
  fpsLocked: SRC.note("657081807721726196"), // 2025-08-14 fps_max locked while connected
  switchHands: SRC.note("4202497395513061959"), // 2024-04-25 switch hands, radar alternate zoom
  switchHandsExplicit: SRC.note("4177730135016140040"), // 2024-05-23 switchhandsleft/right
  grenadeReticle: SRC.note("4202497395512481609"), // 2024-04-25 line-up reticle, radar zoom
  teamId: SRC.note("6851744408515587491"), // 2024-06-14 cl_teamid_overhead_mode
  hudScaling: SRC.note("3687940304689591266"), // 2023-09-08 hud_scaling reset
  hudColor: SRC.note("6662560248439595706"), // 2023-06-14 buy menu follows cl_hud_color
  showpos2023: SRC.note("3650779172082664429"), // 2023-06-30 cl_showpos max speed
  showpos2024: SRC.note("4522269457743085932"), // 2024-10-29 cl_showpos 2
  infiniteAmmo: SRC.note("3687939575937546143"), // 2023-08-31 sv_infinite_ammo 2
  bhop2023: SRC.note("3650779172087295219"), // 2023-07-01 bunnyhop speed limit
  jump2026: SRC.note("511855214544814590"), // 2026-01-21 new jump code, sv_legacy_jump
  trueView: SRC.note("578276333072678914"), // 2025-11-04 cl_demo_predict
  tvDelay: SRC.note("4458095069430284352"), // 2024-11-13 tv_delay below 6 seconds, jump-throw preview
  rush2026: SRC.note("674006995886407685"), // 2026-09-22 ammo_grenade_limit_total, per-mode music
  friendlyFire: SRC.note("4472732402493423622"), // 2024-11-20 mp_teammates_are_enemies
  writeConfigPrompt: SRC.note("499470950023037644"), // 2026-01-30 host_writeconfig_with_prompt
  consoleKey: SRC.note("3747614808342659052"), // 2023-09-29 toggleconsole cannot be bound to mouse1
  buyBinds: SRC.note("529850584204839876"), // 2025-07-02 buy binds disabled in halftime freeze
} as const;

const SOURCE_LABELS: [string, string][] = [
  ["/DumpSource2/convars.txt", "CS2 convar dump of the live build (SteamDatabase GameTracking-CS2)"],
  ["/DumpSource2/commands.txt", "CS2 command dump of the live build (SteamDatabase GameTracking-CS2)"],
  ["/user_keys_default.vcfg", "Default CS2 key bindings file shipped by Valve (GameTracking-CS2)"],
  ["/gamemode_competitive.cfg", "Valve's competitive game mode config (GameTracking-CS2)"],
  ["store.steampowered.com/news/app/730", "Official Counter-Strike 2 release notes (Valve)"],
];

/** Publication date of each official release note cited by the dataset, keyed by Steam announcement id. */
export const NOTE_DATES: Record<string, string> = {
  "3650779172082664429": "2023-06-30",
  "3650779172087295219": "2023-07-01",
  "3687939575937546143": "2023-08-31",
  "3687940304689591266": "2023-09-08",
  "3747614808339498554": "2023-09-29",
  "3747614808342659052": "2023-09-29",
  "4064004264605234735": "2024-02-07",
  "4064004735507957799": "2024-02-08",
  "4177730135016140040": "2024-05-23",
  "4202497395512481609": "2024-04-25",
  "4202497395513061959": "2024-04-25",
  "4257672198473442891": "2024-06-25",
  "4458095069430284352": "2024-11-13",
  "4472732402493423622": "2024-11-20",
  "4522269457743085932": "2024-10-29",
  "499470950023037644": "2026-01-30",
  "511855214544814590": "2026-01-21",
  "529850584204839876": "2025-07-02",
  "578276333072678914": "2025-11-04",
  "6500469346429581891": "2024-08-19",
  "6500469346429600836": "2024-08-19",
  "657081807721726196": "2025-08-14",
  "6662560248439595706": "2023-06-14",
  "672869045073086086": "2026-05-18",
  "674006995886407685": "2026-09-22",
  "674006995886408819": "2026-09-23",
  "675133527946166402": "2026-09-30",
  "6851744408515587491": "2024-06-14",
  "6856237235656946987": "2024-02-16",
};

export function sourceLabel(url: string): string {
  const note = /\/news\/app\/730\/view\/(\d+)/.exec(url);
  if (note && NOTE_DATES[note[1]]) return `Official Counter-Strike 2 release notes, ${NOTE_DATES[note[1]]} (Valve)`;
  for (const [needle, label] of SOURCE_LABELS) if (url.includes(needle)) return label;
  try { return new URL(url).hostname; } catch { return url; }
}

/* ---------- categories ---------- */

export type CategoryInfo = {
  id: CommandCategory;
  label: string;
  /** One-line description for the index page. */
  blurb: string;
  /** Tool slugs worth linking from commands in this category (filtered against the live registry at render time). */
  tools: { slug: string; label: string }[];
};

export const CATEGORIES: CategoryInfo[] = [
  { id: "crosshair", label: "Crosshair", blurb: "Style, size, gap, colour and grenade line-up reticle settings from the rebuilt 2026 crosshair system.", tools: [{ slug: "cs2-crosshair-generator", label: "CS2 Crosshair Generator" }] },
  { id: "viewmodel", label: "Viewmodel", blurb: "Weapon position, viewmodel field of view and left or right hand.", tools: [{ slug: "cs2-viewmodel-generator", label: "CS2 Viewmodel Generator" }] },
  { id: "hud-radar", label: "HUD & radar", blurb: "Radar zoom and rotation, HUD size and colour, safe zones and teammate overlays.", tools: [{ slug: "cs2-radar-settings", label: "CS2 Radar Settings" }, { slug: "cs2-resolution-calculator", label: "CS2 Resolution Calculator" }] },
  { id: "mouse-input", label: "Mouse & input", blurb: "Sensitivity, zoom sensitivity, yaw and pitch, and input behaviour toggles.", tools: [{ slug: "cs2-sensitivity-converter", label: "CS2 Sensitivity Converter" }, { slug: "edpi-calculator", label: "eDPI Calculator" }, { slug: "cm-360-calculator", label: "cm/360 Calculator" }, { slug: "cs2-zoom-sensitivity-calculator", label: "CS2 Zoom Sensitivity Calculator" }] },
  { id: "audio", label: "Audio", blurb: "Master and voice volume, music cues, and who you can hear.", tools: [{ slug: "cs2-autoexec-generator", label: "CS2 Autoexec Generator" }] },
  { id: "network-performance", label: "Network & performance", blurb: "Frame rate caps, the telemetry HUD that replaced net_graph, buffering and latency reports.", tools: [{ slug: "cs2-frame-time-calculator", label: "CS2 Frame Time Calculator" }, { slug: "cs2-autoexec-generator", label: "CS2 Autoexec Generator" }] },
  { id: "binds-config", label: "Binds & config", blurb: "Binding keys, aliases, config files and the actions you can bind.", tools: [{ slug: "cs2-keybind-generator", label: "CS2 Keybind Generator" }, { slug: "cs2-autoexec-generator", label: "CS2 Autoexec Generator" }] },
  { id: "practice", label: "Practice & server (sv_cheats)", blurb: "Private-server practice helpers: noclip, grenade previews, impacts, warmup control.", tools: [{ slug: "cs2-practice-config-generator", label: "CS2 Practice Config Generator" }] },
  { id: "demo-spectating", label: "Demo & spectating", blurb: "Demo playback controls, spectator camera commands and CSTV recording.", tools: [{ slug: "cs2-demo-bookmarks", label: "CS2 Demo Bookmarks" }] },
  { id: "bots", label: "Bots", blurb: "Add, remove, freeze and configure bots on a local or private server.", tools: [{ slug: "cs2-practice-config-generator", label: "CS2 Practice Config Generator" }] },
  { id: "server-rules", label: "Gameplay & server rules", blurb: "Round timers, money, team rules, movement settings and map loading for hosts.", tools: [{ slug: "cs2-practice-config-generator", label: "CS2 Practice Config Generator" }] },
  { id: "misc", label: "Misc", blurb: "Console basics: opening it, searching it, connecting and quitting.", tools: [{ slug: "cs2-autoexec-generator", label: "CS2 Autoexec Generator" }] },
];

const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export function categoryInfo(id: CommandCategory): CategoryInfo {
  return CATEGORY_BY_ID.get(id)!;
}

/* ---------- authoring helper ---------- */

/** "+jump" -> "plus-jump", "cl_crosshair_gap" -> "cl-crosshair-gap". */
export function commandSlug(name: string): string {
  return name.toLowerCase().replace(/^\+/, "plus-").replace(/^-/, "minus-").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export type Draft = {
  name: string;
  type: CommandType;
  /** Default value in the verified build. */
  def?: string;
  /** Verified range / accepted values. */
  values?: string;
  /** Cheat-protected in the verified build. */
  cheats?: true;
  /** Server-side setting or command (host / admin only). */
  server?: true;
  /** Usage line; defaults to "name <value>" for cvars and the bare name for commands. */
  syntax?: string;
  summary: string;
  details: string[];
  /** [console line, explanation] */
  examples: [string, string][];
  /** Related command NAMES (converted to slugs). */
  related: string[];
  /** Extra sources in addition to the build dump. */
  src?: string[];
  /** Replace the default dump source entirely (for bind actions verified against the default key file). */
  onlySrc?: string[];
};

export function define(category: CommandCategory, drafts: Draft[]): CommandEntry[] {
  return drafts.map((d) => ({
    name: d.name,
    slug: commandSlug(d.name),
    category,
    type: d.type,
    ...(d.def !== undefined ? { defaultValue: d.def } : {}),
    ...(d.values !== undefined ? { valueRange: d.values } : {}),
    requiresCheats: d.cheats === true,
    scope: d.server ? "server" : "client",
    syntax: d.syntax ?? (d.type === "cvar" ? `${d.name} <value>` : d.name),
    summary: d.summary,
    details: d.details,
    examples: d.examples.map(([code, note]) => ({ code, note })),
    related: d.related.map(commandSlug),
    sources: d.onlySrc ?? [d.type === "cvar" ? SRC.convars : SRC.commands, ...(d.src ?? [])],
    updated: COMMANDS_UPDATED,
  }));
}
