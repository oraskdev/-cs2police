/**
 * autoexec.cfg builder logic. Only cvars present in the current CS2 build are emitted
 * (GameTracking-CS2 convar dump, reviewed 2026-12-06). Removed CS:GO cvars are listed in REMOVED_CVARS
 * so pasted text can be checked against them.
 */
import { clamp, cvarLine, fmtNum, renderCfg, sanitizePastedCommands, type CfgSection } from "./cfg.logic";
import { DEFAULT_VIEWMODEL, viewmodelCommands, type ViewmodelState } from "./viewmodel.logic";
import { buildBinds, type BindState } from "./keybinds.logic";

export type AutoexecState = {
  mouse: { on: boolean; sensitivity: number; zoomRatio: number; mYaw: number };
  crosshair: { on: boolean; pasted: string };
  viewmodel: { on: boolean } & ViewmodelState;
  hud: { on: boolean; hudColor: number; hudScaling: number; radarScale: number; radarHudScale: number; radarCentered: boolean; radarRotate: boolean; teamIdMode: number; showLoadout: boolean };
  audio: { on: boolean; volume: number; eq: number; isolation: number; perspective: boolean; muteLoseFocus: boolean; voipVolume: number; tenSecond: number };
  network: { on: boolean; bufferTicks: number; maxPing: number; fpsMax: number; fpsMaxUi: number; telemetryFps: number; telemetryPing: number; telemetryLoss: number };
  binds: { on: boolean; map: BindState };
  writeConfig: boolean;
};

export const DEFAULT_AUTOEXEC: AutoexecState = {
  mouse: { on: true, sensitivity: 1.25, zoomRatio: 1, mYaw: 0.022 },
  crosshair: { on: false, pasted: "" },
  viewmodel: { on: true, ...DEFAULT_VIEWMODEL },
  hud: { on: true, hudColor: 0, hudScaling: 1, radarScale: 0.7, radarHudScale: 1, radarCentered: true, radarRotate: true, teamIdMode: 3, showLoadout: true },
  audio: { on: false, volume: 1, eq: 0, isolation: 0, perspective: false, muteLoseFocus: true, voipVolume: 1, tenSecond: 0.04 },
  network: { on: true, bufferTicks: 0, maxPing: 150, fpsMax: 0, fpsMaxUi: 120, telemetryFps: 1, telemetryPing: 1, telemetryLoss: 1 },
  binds: { on: false, map: {} },
  writeConfig: true,
};

export const HUD_COLORS: readonly string[] = ["Team colour", "White", "Bright white", "Light blue", "Blue", "Purple", "Red", "Orange", "Yellow", "Green", "Aqua", "Pink", "Teammate colour"];

/** CS:GO cvars that were removed, can no longer be set, or were superseded (old crosshair units) in CS2. Used to flag pasted lines. */
export const REMOVED_CVARS: readonly string[] = [
  "cl_interp", "cl_updaterate", "cl_cmdrate", "cl_lagcompensation", "cl_predict", "mat_queue_mode", "cl_forcepreload",
  "m_rawinput", "m_customaccel", "m_mouseaccel1", "m_mouseaccel2", "net_graph", "net_graphproportionalfont", "cq_netgraph",
  "cl_crosshairsize", "cl_crosshairthickness", "cl_crosshairgap", "cl_crosshair_outlinethickness", "cl_crosshairusealpha", "cl_crosshairalpha",
  "cl_crosshaircolor", "cl_fixedcrosshairgap", "cl_crosshairgap_useweaponvalue",
  "cl_righthand", "cl_bob_lower_amt", "cl_bobamt_lat", "cl_bobamt_vert", "cl_bobcycle", "cl_viewmodel_shift_left_amt", "cl_viewmodel_shift_right_amt",
  "cl_autowepswitch", "cl_hud_background_alpha", "cl_hud_bomb_under_radar", "cl_hud_healthammo_style", "cl_hud_playercount_pos", "cl_hud_playercount_showcount",
  "cl_disablehtmlmotd", "r_dynamic", "snd_musicvolume_multiplier_inoverlay", "voice_scale", "voice_enable", "closeonbuy",
];
const REMOVED = new Set(REMOVED_CVARS);

const CROSSHAIR_PREFIXES = ["cl_crosshair", "cl_ironsight_dot_scale", "cl_ironsight_usecrosshaircolor", "cl_grenadecrosshair", "cl_show_observer_crosshair"];

/** Keep pasted crosshair commands only; report lines that use removed cvars or are not crosshair commands. */
export function filterCrosshairPaste(text: string): { lines: string[]; removed: string[]; ignored: number } {
  const lines: string[] = [], removed: string[] = [];
  let ignored = 0;
  for (const l of sanitizePastedCommands(text, 60)) {
    const name = l.split(/\s+/)[0].toLowerCase();
    if (REMOVED.has(name)) { removed.push(name); continue; }
    if (!CROSSHAIR_PREFIXES.some((p) => name.startsWith(p))) { ignored++; continue; }
    lines.push(l);
  }
  return { lines, removed: [...new Set(removed)], ignored };
}

const pick = (v: number, allowed: number[], def: number) => (allowed.includes(v) ? v : def);

export function autoexecSections(s: AutoexecState): CfgSection[] {
  const sections: CfgSection[] = [];
  if (s.mouse.on) sections.push({ title: "Mouse", lines: [
    cvarLine("sensitivity", clamp(s.mouse.sensitivity, 0.0001, 8)),
    cvarLine("zoom_sensitivity_ratio", clamp(s.mouse.zoomRatio, 0.01, 3)),
    `m_yaw ${fmtNum(clamp(s.mouse.mYaw, 0.001, 1), 5)}`,
  ] });
  if (s.crosshair.on) {
    const f = filterCrosshairPaste(s.crosshair.pasted);
    sections.push({ title: "Crosshair", note: "Pixel-based crosshair system (September 2026 and later).", lines: f.lines });
  }
  if (s.viewmodel.on) sections.push({ title: "Viewmodel", lines: viewmodelCommands(s.viewmodel) });
  if (s.hud.on) sections.push({ title: "HUD and radar", lines: [
    cvarLine("cl_hud_color", pick(s.hud.hudColor, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 0)),
    cvarLine("hud_scaling", clamp(s.hud.hudScaling, 0.9, 1.1)),
    cvarLine("cl_radar_scale", clamp(s.hud.radarScale, 0.25, 1)),
    cvarLine("cl_hud_radar_scale", clamp(s.hud.radarHudScale, 0.8, 1.3)),
    cvarLine("cl_radar_always_centered", s.hud.radarCentered),
    cvarLine("cl_radar_rotate", s.hud.radarRotate),
    cvarLine("cl_teamid_overhead_mode", pick(s.hud.teamIdMode, [0, 1, 2, 3], 3)),
    cvarLine("cl_showloadout", s.hud.showLoadout),
  ] });
  if (s.audio.on) sections.push({ title: "Audio", lines: [
    cvarLine("volume", clamp(s.audio.volume, 0, 1)),
    cvarLine("snd_headphone_eq", pick(s.audio.eq, [0, 1, 2], 0)),
    cvarLine("snd_spatialize_lerp", clamp(s.audio.isolation, 0, 1)),
    cvarLine("snd_steamaudio_enable_perspective_correction", s.audio.perspective),
    cvarLine("snd_mute_losefocus", s.audio.muteLoseFocus),
    cvarLine("snd_voipvolume", clamp(s.audio.voipVolume, 0, 2)),
    cvarLine("snd_tensecondwarning_volume", clamp(s.audio.tenSecond, 0, 1)),
  ] });
  if (s.network.on) sections.push({ title: "Network, frame rate and telemetry", note: "fps_max cannot be changed while connected to a server, so it is set here at startup.", lines: [
    cvarLine("cl_net_buffer_ticks", pick(s.network.bufferTicks, [0, 1, 2], 0)),
    cvarLine("mm_dedicated_search_maxping", Math.round(clamp(s.network.maxPing, 25, 350))),
    cvarLine("fps_max", Math.round(clamp(s.network.fpsMax, 0, 1000))),
    cvarLine("fps_max_ui", Math.round(clamp(s.network.fpsMaxUi, 0, 1000))),
    cvarLine("cl_hud_telemetry_frametime_show", pick(s.network.telemetryFps, [0, 1, 2], 1)),
    cvarLine("cl_hud_telemetry_ping_show", pick(s.network.telemetryPing, [0, 1, 2], 1)),
    cvarLine("cl_hud_telemetry_net_misdelivery_show", pick(s.network.telemetryLoss, [0, 1, 2], 1)),
  ] });
  if (s.binds.on) sections.push({ title: "Binds", note: "One action per key. CS2 ignores binds that combine several movement or attack inputs.", lines: buildBinds(s.binds.map).lines });
  return sections;
}

export function autoexecCfg(s: AutoexecState): string {
  const footer = s.writeConfig ? ["host_writeconfig", 'echo "autoexec.cfg loaded"'] : ['echo "autoexec.cfg loaded"'];
  return renderCfg(
    [
      "autoexec.cfg - generated by CS2Police (cs2police.com/cs2-autoexec-generator)",
      "Save as: <Steam library>/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg/autoexec.cfg",
      "Launch option: +exec autoexec",
    ],
    autoexecSections(s),
    footer,
  );
}

export const AUTOEXEC_PATHS = {
  windows: "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\csgo\\cfg\\autoexec.cfg",
  linux: "~/.steam/steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg/autoexec.cfg",
} as const;
