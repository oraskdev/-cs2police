/**
 * Key bind and buy bind logic.
 * Action names come from CS2's own default bindings file (game/csgo/cfg/user_keys_default.vcfg) and the
 * GameTracking-CS2 command dump, reviewed 2026-12-06. Buy names are the item class names from items_game.txt
 * without their weapon_/item_ prefix.
 */
import { bindLine } from "./cfg.logic";

export type KeyDef = { id: string; label: string; w?: number };

/** US-layout physical positions. CS2 binds are scancode-based, so the position is what counts. */
export const KEYBOARD_ROWS: KeyDef[][] = [
  [{ id: "ESCAPE", label: "Esc" }, { id: "F1", label: "F1" }, { id: "F2", label: "F2" }, { id: "F3", label: "F3" }, { id: "F4", label: "F4" }, { id: "F5", label: "F5" }, { id: "F6", label: "F6" }, { id: "F7", label: "F7" }, { id: "F8", label: "F8" }, { id: "F9", label: "F9" }, { id: "F10", label: "F10" }, { id: "F11", label: "F11" }, { id: "F12", label: "F12" }],
  [{ id: "`", label: "`" }, ...["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((k) => ({ id: k, label: k })), { id: "-", label: "-" }, { id: "=", label: "=" }, { id: "BACKSPACE", label: "Bksp", w: 1.6 }],
  [{ id: "TAB", label: "Tab", w: 1.4 }, ...["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"].map((k) => ({ id: k, label: k.toUpperCase() })), { id: "[", label: "[" }, { id: "]", label: "]" }, { id: "\\", label: "\\", w: 1.2 }],
  [{ id: "CAPSLOCK", label: "Caps", w: 1.7 }, ...["a", "s", "d", "f", "g", "h", "j", "k", "l"].map((k) => ({ id: k, label: k.toUpperCase() })), { id: "SEMICOLON", label: ";" }, { id: "'", label: "'" }, { id: "ENTER", label: "Enter", w: 1.9 }],
  [{ id: "SHIFT", label: "Shift", w: 2.1 }, ...["z", "x", "c", "v", "b", "n", "m"].map((k) => ({ id: k, label: k.toUpperCase() })), { id: ",", label: "," }, { id: ".", label: "." }, { id: "/", label: "/" }, { id: "RSHIFT", label: "Shift", w: 2.5 }],
  [{ id: "CTRL", label: "Ctrl", w: 1.5 }, { id: "ALT", label: "Alt", w: 1.5 }, { id: "SPACE", label: "Space", w: 6 }, { id: "RALT", label: "Alt", w: 1.5 }, { id: "RCTRL", label: "Ctrl", w: 1.5 }],
];

export const NAV_KEYS: KeyDef[] = [
  { id: "INS", label: "Ins" }, { id: "HOME", label: "Home" }, { id: "PGUP", label: "PgUp" }, { id: "DEL", label: "Del" }, { id: "END", label: "End" }, { id: "PGDN", label: "PgDn" },
  { id: "UPARROW", label: "↑" }, { id: "LEFTARROW", label: "←" }, { id: "DOWNARROW", label: "↓" }, { id: "RIGHTARROW", label: "→" },
];

export const MOUSE_KEYS: KeyDef[] = [
  { id: "MOUSE1", label: "Mouse 1" }, { id: "MOUSE2", label: "Mouse 2" }, { id: "MOUSE3", label: "Mouse 3" }, { id: "MOUSE4", label: "Mouse 4" }, { id: "MOUSE5", label: "Mouse 5" },
  { id: "MWHEELUP", label: "Wheel ↑" }, { id: "MWHEELDOWN", label: "Wheel ↓" },
];

/** Numpad in physical layout order (4 columns). Names are the Source key names for the keypad. */
export const NUMPAD_KEYS: KeyDef[] = [
  { id: "KP_SLASH", label: "/" }, { id: "KP_MULTIPLY", label: "*" }, { id: "KP_MINUS", label: "-" }, { id: "KP_PLUS", label: "+" },
  { id: "KP_HOME", label: "7" }, { id: "KP_UPARROW", label: "8" }, { id: "KP_PGUP", label: "9" }, { id: "KP_ENTER", label: "Ent" },
  { id: "KP_LEFTARROW", label: "4" }, { id: "KP_5", label: "5" }, { id: "KP_RIGHTARROW", label: "6" }, { id: "KP_DEL", label: "." },
  { id: "KP_END", label: "1" }, { id: "KP_DOWNARROW", label: "2" }, { id: "KP_PGDN", label: "3" }, { id: "KP_INS", label: "0" },
];

export const FUNCTION_KEYS: KeyDef[] = KEYBOARD_ROWS[0].slice(1);

export const ALL_KEYS: KeyDef[] = [...KEYBOARD_ROWS.flat(), ...NAV_KEYS, ...MOUSE_KEYS, ...NUMPAD_KEYS];
const KEY_IDS = new Set(ALL_KEYS.map((k) => k.id));
export const isKnownKey = (id: string) => KEY_IDS.has(id);

export type BindAction = { id: string; command: string; label: string; group: string; note?: string; needsCheats?: boolean };

export const BIND_ACTIONS: BindAction[] = [
  { id: "forward", command: "+forward", label: "Move forward", group: "Movement" },
  { id: "back", command: "+back", label: "Move backward", group: "Movement" },
  { id: "left", command: "+left", label: "Strafe left", group: "Movement" },
  { id: "right", command: "+right", label: "Strafe right", group: "Movement" },
  { id: "jump", command: "+jump", label: "Jump", group: "Movement", note: "Binding jump to the mouse wheel is allowed: it is still one action per input." },
  { id: "duck", command: "+duck", label: "Crouch", group: "Movement" },
  { id: "sprint", command: "+sprint", label: "Walk (hold)", group: "Movement", note: "CS2 calls the walk modifier +sprint." },
  { id: "attack", command: "+attack", label: "Fire", group: "Combat" },
  { id: "attack2", command: "+attack2", label: "Secondary fire / scope", group: "Combat" },
  { id: "reload", command: "+reload", label: "Reload (hold for silent reload)", group: "Combat" },
  { id: "use", command: "+use", label: "Use / defuse / pick up", group: "Combat" },
  { id: "inspect", command: "+lookatweapon", label: "Inspect weapon", group: "Combat" },
  { id: "drop", command: "drop", label: "Drop weapon", group: "Combat" },
  { id: "switchhands", command: "switchhands", label: "Switch viewmodel hand", group: "Combat" },
  { id: "slot1", command: "slot1", label: "Primary weapon", group: "Weapon slots" },
  { id: "slot2", command: "slot2", label: "Pistol", group: "Weapon slots" },
  { id: "slot3", command: "slot3", label: "Knife / Zeus", group: "Weapon slots" },
  { id: "slot4", command: "slot4", label: "Cycle grenades", group: "Weapon slots" },
  { id: "slot5", command: "slot5", label: "Bomb", group: "Weapon slots" },
  { id: "lastinv", command: "lastinv", label: "Last weapon used", group: "Weapon slots" },
  { id: "invnext", command: "invnext", label: "Next weapon", group: "Weapon slots" },
  { id: "invprev", command: "invprev", label: "Previous weapon", group: "Weapon slots" },
  { id: "slot6", command: "slot6", label: "HE grenade", group: "Grenade slots" },
  { id: "slot7", command: "slot7", label: "Flashbang", group: "Grenade slots" },
  { id: "slot8", command: "slot8", label: "Smoke grenade", group: "Grenade slots" },
  { id: "slot9", command: "slot9", label: "Decoy grenade", group: "Grenade slots" },
  { id: "slot10", command: "slot10", label: "Molotov / incendiary", group: "Grenade slots" },
  { id: "slot12", command: "slot12", label: "Healthshot (modes that have it)", group: "Grenade slots" },
  { id: "quickgrenade", command: "+quickgrenaderadial", label: "Grenade radial menu (hold)", group: "Grenade slots" },
  { id: "voice", command: "+voicerecord", label: "Push to talk", group: "Communication" },
  { id: "chat", command: "messagemode", label: "Chat (all)", group: "Communication" },
  { id: "teamchat", command: "messagemode2", label: "Chat (team)", group: "Communication" },
  { id: "ping", command: "player_ping", label: "Ping location", group: "Communication" },
  { id: "radial1", command: "+radialradio", label: "Chat wheel 1 (hold)", group: "Communication" },
  { id: "radial2", command: "+radialradio2", label: "Chat wheel 2 (hold)", group: "Communication" },
  { id: "radial3", command: "+radialradio3", label: "Chat wheel 3 (hold)", group: "Communication" },
  { id: "radio", command: "radio", label: "Radio menu", group: "Communication" },
  { id: "spray", command: "+spray_menu", label: "Graffiti menu (hold)", group: "Communication" },
  { id: "buymenu", command: "buymenu", label: "Open buy menu", group: "Buying" },
  { id: "autobuy", command: "autobuy", label: "Autobuy", group: "Buying" },
  { id: "rebuy", command: "rebuy", label: "Rebuy previous round", group: "Buying" },
  { id: "sellbackall", command: "sellbackall", label: "Refund all purchases", group: "Buying" },
  { id: "scores", command: "+showscores", label: "Scoreboard (hold)", group: "Interface" },
  { id: "teamequip", command: "+cl_show_team_equipment", label: "Show team equipment (hold)", group: "Interface" },
  { id: "loadout", command: "show_loadout_toggle", label: "Toggle inventory display", group: "Interface" },
  { id: "radarzoom", command: "toggleradarscale", label: "Toggle radar zoom", group: "Interface" },
  { id: "teammenu", command: "teammenu", label: "Choose team", group: "Interface" },
  { id: "console", command: "toggleconsole", label: "Toggle console", group: "Interface", note: "CS2 does not allow toggleconsole on Mouse 1." },
  { id: "noclip", command: "noclip", label: "Noclip (practice)", group: "Practice (sv_cheats 1)", needsCheats: true },
  { id: "rethrow", command: "sv_rethrow_last_grenade", label: "Rethrow last grenade (practice)", group: "Practice (sv_cheats 1)", needsCheats: true },
  { id: "botplace", command: "bot_place", label: "Place bot at crosshair (practice)", group: "Practice (sv_cheats 1)", needsCheats: true },
];

const ACTION_BY_ID = new Map(BIND_ACTIONS.map((a) => [a.id, a]));
export const actionById = (id: string) => ACTION_BY_ID.get(id);

/** CS2's own defaults (game/csgo/cfg/user_keys_default.vcfg), limited to actions offered here. */
export const DEFAULT_BINDS: Record<string, string> = {
  w: "forward", s: "back", a: "left", d: "right", SPACE: "jump", CTRL: "duck", SHIFT: "sprint",
  MOUSE1: "attack", MOUSE2: "attack2", r: "reload", e: "use", f: "inspect", g: "drop", h: "switchhands",
  "1": "slot1", "2": "slot2", "3": "slot3", "4": "slot4", "5": "slot5", "6": "slot6", "7": "slot7", "8": "slot8", "9": "slot9", "0": "slot10",
  x: "slot12", q: "lastinv", MWHEELDOWN: "invnext", MWHEELUP: "invprev",
  MOUSE4: "voice", y: "chat", u: "teamchat", MOUSE3: "ping", c: "radial1", v: "radial2", z: "radio", t: "spray",
  b: "buymenu", F3: "autobuy", F4: "rebuy", DEL: "sellbackall", TAB: "scores", i: "loadout", m: "teammenu", "`": "console",
};

/** key id -> action id */
export type BindState = Record<string, string>;

/**
 * The commands Valve listed on 19 Aug 2024: a bind containing more than one of these is ignored by the game
 * unless the cheat-protected cl_allow_multi_input_binds is on.
 */
export const RESTRICTED_INPUTS: readonly string[] = [
  "sprint", "reload", "attack", "attack2", "turnleft", "turnright", "turnup", "turndown", "forward", "back", "left", "right",
  "moveup", "movedown", "klook", "use", "jump", "duck", "strafe", "zoom", "yaw", "pitch", "forwardback", "rightleft",
];
const RESTRICTED = new Set(RESTRICTED_INPUTS);

/** How many restricted movement/attack inputs a bind string contains. More than one means CS2 ignores the bind. */
export function countRestrictedInputs(command: string): number {
  let n = 0;
  for (const part of command.split(";")) {
    const first = part.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    if (RESTRICTED.has(first.replace(/^[+-]/, ""))) n++;
  }
  return n;
}

export function isDisallowedBind(command: string): boolean {
  return countRestrictedInputs(command) > 1;
}

export function buildBinds(state: BindState): { lines: string[]; warnings: string[] } {
  const lines: string[] = [];
  const warnings: string[] = [];
  for (const key of ALL_KEYS) {
    const a = ACTION_BY_ID.get(state[key.id] ?? "");
    if (!a) continue;
    if (a.id === "console" && key.id === "MOUSE1") { warnings.push("toggleconsole cannot be bound to MOUSE1 in CS2; that bind was skipped."); continue; }
    lines.push(bindLine(key.id, a.command));
  }
  const used = new Set(Object.values(state));
  for (const must of ["forward", "back", "left", "right", "attack"]) {
    if (!used.has(must)) warnings.push(`No key is bound to "${ACTION_BY_ID.get(must)!.label}".`);
  }
  if ([...used].some((id) => ACTION_BY_ID.get(id)?.needsCheats)) warnings.push("Practice binds only work on a server with sv_cheats 1.");
  return { lines, warnings };
}

/* ------------------------------------------------------------------ buy binds */

export type BuyItem = { id: string; label: string; group: "Rifles" | "SMGs" | "Heavy" | "Pistols" | "Grenades" | "Gear"; team: "T" | "CT" | "Both" };

export const BUY_ITEMS: BuyItem[] = [
  { id: "ak47", label: "AK-47", group: "Rifles", team: "T" }, { id: "m4a1", label: "M4A4", group: "Rifles", team: "CT" },
  { id: "m4a1_silencer", label: "M4A1-S", group: "Rifles", team: "CT" }, { id: "galilar", label: "Galil AR", group: "Rifles", team: "T" },
  { id: "famas", label: "FAMAS", group: "Rifles", team: "CT" }, { id: "sg556", label: "SG 553", group: "Rifles", team: "T" },
  { id: "aug", label: "AUG", group: "Rifles", team: "CT" }, { id: "awp", label: "AWP", group: "Rifles", team: "Both" },
  { id: "ssg08", label: "SSG 08", group: "Rifles", team: "Both" }, { id: "g3sg1", label: "G3SG1", group: "Rifles", team: "T" },
  { id: "scar20", label: "SCAR-20", group: "Rifles", team: "CT" },
  { id: "mac10", label: "MAC-10", group: "SMGs", team: "T" }, { id: "mp9", label: "MP9", group: "SMGs", team: "CT" },
  { id: "mp7", label: "MP7", group: "SMGs", team: "Both" }, { id: "mp5sd", label: "MP5-SD", group: "SMGs", team: "Both" },
  { id: "ump45", label: "UMP-45", group: "SMGs", team: "Both" }, { id: "p90", label: "P90", group: "SMGs", team: "Both" },
  { id: "bizon", label: "PP-Bizon", group: "SMGs", team: "Both" },
  { id: "nova", label: "Nova", group: "Heavy", team: "Both" }, { id: "xm1014", label: "XM1014", group: "Heavy", team: "Both" },
  { id: "mag7", label: "MAG-7", group: "Heavy", team: "CT" }, { id: "sawedoff", label: "Sawed-Off", group: "Heavy", team: "T" },
  { id: "m249", label: "M249", group: "Heavy", team: "Both" }, { id: "negev", label: "Negev", group: "Heavy", team: "Both" },
  { id: "glock", label: "Glock-18", group: "Pistols", team: "T" }, { id: "hkp2000", label: "P2000", group: "Pistols", team: "CT" },
  { id: "usp_silencer", label: "USP-S", group: "Pistols", team: "CT" }, { id: "p250", label: "P250", group: "Pistols", team: "Both" },
  { id: "elite", label: "Dual Berettas", group: "Pistols", team: "Both" }, { id: "fiveseven", label: "Five-SeveN", group: "Pistols", team: "CT" },
  { id: "tec9", label: "Tec-9", group: "Pistols", team: "T" }, { id: "cz75a", label: "CZ75-Auto", group: "Pistols", team: "Both" },
  { id: "deagle", label: "Desert Eagle", group: "Pistols", team: "Both" }, { id: "revolver", label: "R8 Revolver", group: "Pistols", team: "Both" },
  { id: "smokegrenade", label: "Smoke grenade", group: "Grenades", team: "Both" }, { id: "flashbang", label: "Flashbang", group: "Grenades", team: "Both" },
  { id: "hegrenade", label: "HE grenade", group: "Grenades", team: "Both" }, { id: "molotov", label: "Molotov", group: "Grenades", team: "T" },
  { id: "incgrenade", label: "Incendiary grenade", group: "Grenades", team: "CT" }, { id: "decoy", label: "Decoy grenade", group: "Grenades", team: "Both" },
  { id: "vest", label: "Kevlar vest", group: "Gear", team: "Both" }, { id: "vesthelm", label: "Kevlar + helmet", group: "Gear", team: "Both" },
  { id: "defuser", label: "Defuse kit", group: "Gear", team: "CT" }, { id: "taser", label: "Zeus x27", group: "Gear", team: "Both" },
];

const BUY_BY_ID = new Map(BUY_ITEMS.map((i) => [i.id, i]));
export const buyItemById = (id: string) => BUY_BY_ID.get(id);

/** key id -> ordered item ids */
export type BuyBindState = Record<string, string[]>;

export const MAX_ITEMS_PER_KEY = 6;

export function buyCommand(itemIds: string[]): string {
  return itemIds.filter((id) => BUY_BY_ID.has(id)).slice(0, MAX_ITEMS_PER_KEY).map((id) => `buy ${id}`).join("; ");
}

export function buildBuyBinds(state: BuyBindState): string[] {
  const lines: string[] = [];
  for (const key of [...NUMPAD_KEYS, ...FUNCTION_KEYS, ...NAV_KEYS]) {
    const cmd = buyCommand(state[key.id] ?? []);
    if (cmd) lines.push(bindLine(key.id, cmd));
  }
  return lines;
}

/** A ready-made starting layout on the numpad. Each side-specific pair shares a key: the wrong side's purchase is simply refused. */
export const BUY_PRESET: BuyBindState = {
  KP_HOME: ["ak47", "m4a1", "m4a1_silencer"], KP_UPARROW: ["awp"], KP_PGUP: ["galilar", "famas"],
  KP_LEFTARROW: ["mac10", "mp9"], KP_5: ["deagle"], KP_RIGHTARROW: ["vesthelm", "vest"],
  KP_END: ["smokegrenade"], KP_DOWNARROW: ["flashbang"], KP_PGDN: ["hegrenade"],
  KP_INS: ["molotov", "incgrenade"], KP_DEL: ["defuser"],
};
