/**
 * Launch option builder logic.
 * Status meanings: "works" = documented by Valve or directly observable; "unconfirmed" = accepted by the launcher
 * but with no Valve documentation or reproducible measurement for CS2; "obsolete" = does nothing in CS2.
 */
import { clamp } from "./cfg.logic";

export type LaunchStatus = "works" | "unconfirmed" | "obsolete";
export type LaunchOption = {
  id: string; flag: string; status: LaunchStatus; label: string;
  /** What it does. */
  what: string;
  /** Honest note about measurable effect. */
  effect: string;
  /** Numeric argument, if any. */
  arg?: { label: string; min: number; max: number; def: number };
  /** IDs that cannot be combined with this one. */
  conflicts?: string[];
  warn?: string;
};

export const LAUNCH_OPTIONS: LaunchOption[] = [
  { id: "console", flag: "-console", status: "works", label: "Open the developer console at launch", what: "Enables and opens the console when the game starts.", effect: "Convenience only. No performance effect. The same switch exists in Settings > Game > Enable Developer Console." },
  { id: "exec", flag: "+exec autoexec", status: "works", label: "Run autoexec.cfg at launch", what: "Executes game/csgo/cfg/autoexec.cfg once the engine starts.", effect: "No performance effect by itself; it only guarantees your config file is applied." },
  { id: "fullscreen", flag: "-fullscreen", status: "works", label: "Force exclusive fullscreen", what: "Starts the game in fullscreen mode.", effect: "Same result as choosing Fullscreen in Video settings. Useful mainly to recover from a broken display setting.", conflicts: ["sw"] },
  { id: "sw", flag: "-sw", status: "works", label: "Force windowed mode", what: "Starts the game in a window.", effect: "Recovery tool; windowed modes are not a performance setting.", conflicts: ["fullscreen"] },
  { id: "vulkan", flag: "-vulkan", status: "works", label: "Use the Vulkan renderer (Windows)", what: "Switches the Windows client from Direct3D 11 to Vulkan. Linux always uses Vulkan.", effect: "Results vary by GPU and driver; Valve publishes no performance figures. Test it on your own system and remove it if frame pacing gets worse." },
  { id: "fpsmax", flag: "+fps_max", status: "works", label: "Set the frame-rate cap at launch", what: "Sets the fps_max cvar before you connect anywhere. 0 means no limit.", effect: "Equivalent to the Maximum FPS In Game slider. Since 14 Aug 2025 fps_max cannot be changed while connected to a server, so setting it at launch or in the menu is the reliable way.", arg: { label: "FPS cap (0 = unlimited)", min: 0, max: 1000, def: 0 } },
  { id: "joy", flag: "-joy", status: "works", label: "Re-enable joystick / controller input", what: "Restores controller input, which CS2 ignores by default since 29 May 2024.", effect: "Only for players who actually use a controller. Not an officially supported way to play." },
  { id: "thirdparty", flag: "-allow_third_party_software", status: "unconfirmed", label: "Allow third-party software to inject", what: "The CS:GO Trusted Mode switch that let programs injecting into the game process (some capture or overlay tools) load.", effect: "No performance benefit. We could not confirm from Valve's CS2 release notes or the game dump that CS2 still reads it. In CS:GO, Valve warned that playing with it could affect your Trust Score. Only use it if a tool you need requires it.", warn: "May negatively affect Trust." },
  { id: "novid", flag: "-novid", status: "unconfirmed", label: "Skip the intro video", what: "Skipped the Valve intro movie in CS:GO.", effect: "No measurable performance effect in any Source game; it only ever saved a few seconds at startup. Not documented by Valve for CS2." },
  { id: "high", flag: "-high", status: "unconfirmed", label: "High process priority", what: "Asks Windows to run the game at high CPU priority.", effect: "No reproducible FPS gain has been published for CS2. On a busy PC it can starve voice chat or capture software. Closing background programs is the safer route." },
  { id: "refresh", flag: "-refresh", status: "unconfirmed", label: "Request a refresh rate", what: "Requests a display refresh rate in fullscreen.", effect: "Video settings has a Refresh Rate option, and CS2 warns you at startup if the display runs below its maximum. Prefer the menu.", arg: { label: "Refresh rate (Hz)", min: 50, max: 600, def: 240 } },
  { id: "res", flag: "-w", status: "unconfirmed", label: "Request a resolution", what: "Requests a window or fullscreen size with -w <width> -h <height>.", effect: "Not a performance setting on its own; Video settings is the supported way to choose a resolution." },
  { id: "threads", flag: "-threads", status: "unconfirmed", label: "Set worker thread count", what: "Was used in Source 1 games to hint the thread count.", effect: "Source 2 sizes its thread pool automatically. There is no Valve documentation or reproducible benefit for CS2, and wrong values can reduce performance.", arg: { label: "Threads", min: 2, max: 64, def: 8 } },
];

/** CS:GO-era options that have no effect in CS2. Shown as a reference list, never added to the output. */
export const OBSOLETE_OPTIONS: { flag: string; why: string }[] = [
  { flag: "-tickrate 128", why: "Tick rate is fixed by the server; CS2 uses 64-tick servers with sub-tick input. The client cannot choose it." },
  { flag: "-nojoy", why: "Joystick input has been ignored by default since the 29 May 2024 update, so there is nothing left to disable. The opposite flag, -joy, re-enables it." },
  { flag: "-d3d9ex / -dxlevel", why: "CS2 has no DirectX 9 renderer. Windows uses Direct3D 11 or Vulkan." },
  { flag: "+cl_forcepreload 1", why: "The cvar does not exist in CS2." },
  { flag: "+mat_queue_mode 2", why: "The cvar does not exist in CS2; Source 2 rendering is always multithreaded." },
  { flag: "+cl_interp / +cl_interp_ratio", why: "cl_interp can no longer be set (7 Feb 2024). Use the in-game Buffering to smooth over packet loss setting (cl_net_buffer_ticks) instead." },
  { flag: "+cl_updaterate / +cl_cmdrate", why: "Both cvars were removed. Sub-tick networking does not use them." },
  { flag: "+r_dynamic 0 / +cl_disablehtmlmotd 1", why: "Neither cvar exists in CS2." },
  { flag: "-processheap / -nod3d9ex / -lv", why: "Source 1 options with no CS2 equivalent." },
];

export type LaunchState = { selected: string[]; args: Record<string, number>; width: number; height: number };

export const DEFAULT_LAUNCH: LaunchState = { selected: ["console", "exec"], args: {}, width: 1920, height: 1080 };

export function toggleLaunch(state: LaunchState, id: string): LaunchState {
  const opt = LAUNCH_OPTIONS.find((o) => o.id === id);
  if (!opt) return state;
  if (state.selected.includes(id)) return { ...state, selected: state.selected.filter((s) => s !== id) };
  const without = state.selected.filter((s) => !(opt.conflicts ?? []).includes(s));
  return { ...state, selected: [...without, id] };
}

export function buildLaunchString(state: LaunchState): string {
  const parts: string[] = [];
  for (const o of LAUNCH_OPTIONS) {
    if (!state.selected.includes(o.id)) continue;
    if (o.id === "res") {
      parts.push(`-w ${Math.round(clamp(state.width, 640, 7680))} -h ${Math.round(clamp(state.height, 480, 4320))}`);
    } else if (o.arg) {
      parts.push(`${o.flag} ${Math.round(clamp(state.args[o.id] ?? o.arg.def, o.arg.min, o.arg.max))}`);
    } else parts.push(o.flag);
  }
  // Flags first, +commands last: the conventional order and easier to read.
  return [...parts.filter((p) => p.startsWith("-")), ...parts.filter((p) => p.startsWith("+"))].join(" ");
}

/** Flags in a pasted launch string that are on the obsolete list or unknown to this tool. */
export function auditLaunchString(input: string): { token: string; status: LaunchStatus | "unknown"; note: string }[] {
  const out: { token: string; status: LaunchStatus | "unknown"; note: string }[] = [];
  const tokens = input.trim().split(/\s+/).filter((t) => /^[-+]/.test(t));
  for (const t of tokens) {
    const lower = t.toLowerCase();
    const known = LAUNCH_OPTIONS.find((o) => o.flag.split(" ")[0] === lower || (o.id === "res" && lower === "-h") || (o.id === "refresh" && lower === "-freq") || (o.id === "exec" && lower === "+exec"));
    if (known) { out.push({ token: t, status: known.status, note: known.effect }); continue; }
    const dead = OBSOLETE_OPTIONS.find((o) => o.flag.split(/[\s/]+/).some((f) => f.toLowerCase() === lower));
    if (dead) { out.push({ token: t, status: "obsolete", note: dead.why }); continue; }
    out.push({ token: t, status: "unknown", note: "Not in our verified list. If it is a +cvar, check that the cvar still exists in CS2." });
  }
  return out;
}
