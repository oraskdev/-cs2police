import { describe, expect, it } from "vitest";
import { DEFAULT_CROSSHAIR, crosshairCommands } from "@/tools/config/crosshair.logic";
import { DEFAULT_VIEWMODEL, viewmodelCommands } from "@/tools/config/viewmodel.logic";
import { DEFAULT_RADAR, radarCommands } from "@/tools/config/radar.logic";
import { AUDIO_SETTINGS, DEFAULT_AUDIO, audioCommands } from "@/tools/config/audio.logic";
import { DEFAULT_PRACTICE, practiceCfg, type PracticeState } from "@/tools/config/practice.logic";
import { BIND_ACTIONS, BUY_ITEMS, DEFAULT_BINDS } from "@/tools/config/keybinds.logic";
import { DEFAULT_AUTOEXEC, REMOVED_CVARS, autoexecCfg, type AutoexecState } from "@/tools/config/autoexec.logic";
import { LAUNCH_OPTIONS } from "@/tools/config/launch.logic";

/**
 * Names reported as absent from, or developer-only in, the CS2 build dump
 * (GameTracking-CS2 DumpSource2, checked 2026-12-06). No generator may emit any of them.
 */
const DEAD = new Set([
  ...REMOVED_CVARS,
  "snd_use_hrtf", "mat_vsync", "r_drawothermodels", "sv_grenade_trajectory", "sv_grenade_trajectory_time", "cl_grenadepreview",
  "zoom_sensitivity_ratio_mouse", "cl_disablefreezecam", "bindtoggle", "r_low_latency", "apply_crosshair_code", "viewmodel_presetpos",
  "cl_interp_ratio", "m_mouseaccel1",
]);

/** Every command or cvar name the generators can write, with all options switched on. */
export function emittedNames(): string[] {
  const names = new Set<string>();
  const addLines = (lines: string[]) => {
    for (const raw of lines) {
      const l = raw.trim();
      if (!l || l.startsWith("//")) continue;
      const bind = l.match(/^bind\s+"[^"]+"\s+"([^"]*)"$/);
      const cmds = bind ? bind[1].split(";") : [l];
      if (bind) names.add("bind");
      for (const c of cmds) { const n = c.trim().split(/\s+/)[0]; if (n) names.add(n.toLowerCase()); }
    }
  };
  for (let style = 0; style <= 9; style++) addLines(crosshairCommands({ ...DEFAULT_CROSSHAIR, style }));
  addLines(viewmodelCommands({ ...DEFAULT_VIEWMODEL, leftHanded: true }));
  addLines(radarCommands(DEFAULT_RADAR));
  addLines(audioCommands(DEFAULT_AUDIO, false));
  for (const s of AUDIO_SETTINGS) names.add(s.cvar);
  const allOn: PracticeState = {
    ...DEFAULT_PRACTICE, respawn: true, showImpacts: true, noFallDamage: true, botsCrouch: true, showPosition: true, bots: "one-each",
    noclipKey: "n", rethrowKey: "j", botPlaceKey: "k",
  };
  addLines(practiceCfg(allOn).split("\n"));
  addLines(practiceCfg({ ...allOn, bots: "kick", infiniteAmmo: 1 }).split("\n"));
  for (const a of BIND_ACTIONS) addLines([a.command]);
  for (const c of Object.values(DEFAULT_BINDS)) { const a = BIND_ACTIONS.find((x) => x.id === c); addLines([a ? a.command : c]); }
  names.add("buy");
  const full: AutoexecState = {
    ...DEFAULT_AUTOEXEC,
    crosshair: { on: true, pasted: crosshairCommands(DEFAULT_CROSSHAIR).join("\n") },
    audio: { ...DEFAULT_AUTOEXEC.audio, on: true },
    binds: { on: true, map: DEFAULT_BINDS },
  };
  addLines(autoexecCfg(full).split("\n"));
  return [...names].sort();
}

describe("names emitted by the config generators", () => {
  const names = emittedNames();
  it("emits a substantial, well-formed set", () => {
    expect(names.length).toBeGreaterThan(100);
    for (const n of names) expect(n).toMatch(/^[+\-]?[a-z0-9_]+$/);
  });
  it("never emits a removed, renamed or developer-only name", () => {
    expect(names.filter((n) => DEAD.has(n))).toEqual([]);
  });
  it("buy items are plain item names", () => {
    for (const b of BUY_ITEMS) expect(b.id).toMatch(/^[a-z0-9_]+$/);
  });
  it("selectable launch options do not use removed cvars", () => {
    for (const o of LAUNCH_OPTIONS.filter((x) => x.status !== "obsolete")) expect(DEAD.has(o.flag.replace(/^[+\-]/, "").split(" ")[0])).toBe(false);
  });
  if (process.env.CFG_PRINT_NAMES) it("prints", () => { console.log("NAMES:" + names.join(",")); });
});
