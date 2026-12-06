import { describe, expect, it } from "vitest";
import { DEFAULT_AUTOEXEC, REMOVED_CVARS, autoexecCfg, autoexecSections, filterCrosshairPaste } from "@/tools/config/autoexec.logic";

describe("autoexec builder", () => {
  it("never emits removed CS:GO cvars", () => {
    const all = { ...DEFAULT_AUTOEXEC, crosshair: { on: true, pasted: "cl_crosshair_gap 2" }, audio: { ...DEFAULT_AUTOEXEC.audio, on: true }, binds: { on: true, map: { w: "forward" } } };
    const names = autoexecCfg(all).split("\n").filter((l) => l && !l.startsWith("//")).map((l) => l.split(" ")[0]);
    for (const n of names) expect(REMOVED_CVARS).not.toContain(n);
    for (const dead of ["cl_interp", "cl_updaterate", "cl_cmdrate", "mat_queue_mode", "m_rawinput", "net_graph"]) expect(REMOVED_CVARS).toContain(dead);
  });
  it("renders the default file with header, sections and footer", () => {
    const cfg = autoexecCfg(DEFAULT_AUTOEXEC);
    expect(cfg.split("\n")[0]).toMatch(/^\/\/ autoexec\.cfg/);
    expect(cfg).toContain("game/csgo/cfg/autoexec.cfg");
    expect(cfg).toContain("+exec autoexec");
    expect(cfg).toContain("// ---- Mouse ----\nsensitivity 1.25\nzoom_sensitivity_ratio 1\nm_yaw 0.022");
    expect(cfg).toContain("viewmodel_fov 60");
    expect(cfg).toContain("cl_net_buffer_ticks 0");
    expect(cfg).toContain("host_writeconfig");
    expect(cfg).not.toContain("---- Audio ----");
    expect(autoexecSections(DEFAULT_AUTOEXEC).map((s) => s.title)).toEqual(["Mouse", "Viewmodel", "HUD and radar", "Network, frame rate and telemetry"]);
  });
  it("clamps values to CS2 ranges", () => {
    const cfg = autoexecCfg({ ...DEFAULT_AUTOEXEC, mouse: { on: true, sensitivity: 99, zoomRatio: 0, mYaw: 0.022 }, network: { ...DEFAULT_AUTOEXEC.network, bufferTicks: 9, maxPing: 5, fpsMax: -3 }, hud: { ...DEFAULT_AUTOEXEC.hud, hudScaling: 3, hudColor: 44 } });
    for (const l of ["sensitivity 8", "zoom_sensitivity_ratio 0.01", "cl_net_buffer_ticks 0", "mm_dedicated_search_maxping 25", "fps_max 0", "hud_scaling 1.1", "cl_hud_color 0"]) expect(cfg).toContain(l);
  });
  it("filters pasted crosshair commands", () => {
    const f = filterCrosshairPaste("cl_crosshairsize 2\ncl_crosshair_length 8; cl_crosshairstyle 4\nsensitivity 2\ncl_ironsight_dot_scale 1\nquit");
    expect(f.lines).toEqual(["cl_crosshair_length 8", "cl_crosshairstyle 4", "cl_ironsight_dot_scale 1"]);
    expect(f.removed).toEqual(["cl_crosshairsize"]);
    expect(f.ignored).toBe(2);
  });
  it("includes binds and can skip host_writeconfig", () => {
    const cfg = autoexecCfg({ ...DEFAULT_AUTOEXEC, writeConfig: false, binds: { on: true, map: { MWHEELDOWN: "jump", SPACE: "jump" } } });
    expect(cfg).toContain('bind "SPACE" "+jump"\nbind "MWHEELDOWN" "+jump"');
    expect(cfg).not.toContain("host_writeconfig");
  });
});
