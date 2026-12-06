import { describe, expect, it } from "vitest";
import { DEFAULT_VIEWMODEL, VIEWMODEL_PRESETS, VIEWMODEL_SPECS, matchPreset, normalizeViewmodel, previewPlacement, viewmodelCommands, viewmodelOneLiner } from "@/tools/config/viewmodel.logic";
import { DEFAULT_RADAR, RADAR_PRESETS, normalizeRadar, radarCommands, radarPreview } from "@/tools/config/radar.logic";
import { AUDIO_SETTINGS, DEFAULT_AUDIO, audioCommands } from "@/tools/config/audio.logic";

describe("viewmodel", () => {
  it("uses CS2's ranges", () => {
    expect([VIEWMODEL_SPECS.fov.min, VIEWMODEL_SPECS.fov.max]).toEqual([60, 68]);
    expect([VIEWMODEL_SPECS.x.min, VIEWMODEL_SPECS.x.max]).toEqual([-2, 2.5]);
    expect(normalizeViewmodel({ fov: 90, x: 9, y: -9, z: 9, leftHanded: false })).toEqual({ fov: 68, x: 2.5, y: -2, z: 2, leftHanded: false });
  });
  it("outputs commands and recognises presets", () => {
    expect(viewmodelCommands(DEFAULT_VIEWMODEL)).toEqual(["viewmodel_fov 60", "viewmodel_offset_x 1", "viewmodel_offset_y 1", "viewmodel_offset_z -1", "cl_prefer_lefthanded 0"]);
    const classic = VIEWMODEL_PRESETS.find((p) => p.id === "classic")!;
    expect(viewmodelOneLiner({ ...classic.values, leftHanded: true })).toBe("viewmodel_fov 68; viewmodel_offset_x 2.5; viewmodel_offset_y 0; viewmodel_offset_z -1.5; cl_prefer_lefthanded 1");
    expect(matchPreset({ ...classic.values, leftHanded: false })?.presetpos).toBe(2);
    expect(matchPreset(DEFAULT_VIEWMODEL)?.presetpos).toBe(1);
    expect(matchPreset({ fov: 61, x: 0, y: 0, z: 0, leftHanded: false })).toBeNull();
    expect(VIEWMODEL_PRESETS.some((p) => /couch/i.test(p.name))).toBe(false);
  });
  it("moves the schematic in the right direction", () => {
    const base = previewPlacement(DEFAULT_VIEWMODEL);
    expect(previewPlacement({ ...DEFAULT_VIEWMODEL, x: 2.5 }).cx).toBeGreaterThan(base.cx);
    expect(previewPlacement({ ...DEFAULT_VIEWMODEL, z: 2 }).cy).toBeLessThan(base.cy);
    expect(previewPlacement({ ...DEFAULT_VIEWMODEL, fov: 68 }).scale).toBeLessThan(base.scale);
    expect(previewPlacement({ ...DEFAULT_VIEWMODEL, y: -2 }).scale).toBeGreaterThan(base.scale);
    const left = previewPlacement({ ...DEFAULT_VIEWMODEL, leftHanded: true });
    expect(left.mirrored).toBe(true);
    expect(left.cx).toBeCloseTo(320 - base.cx, 5);
  });
});

describe("radar", () => {
  it("emits defaults and clamps", () => {
    expect(radarCommands(DEFAULT_RADAR)).toEqual([
      "cl_radar_scale 0.7", "cl_radar_scale_alternate 1", "cl_radar_scale_dynamic 0", "cl_radar_always_centered 1", "cl_radar_rotate 1",
      "cl_radar_icon_scale_min 0.6", "cl_radar_square_with_scoreboard 1", "cl_radar_square_always 0", "cl_hud_radar_scale 1",
      "cl_hud_radar_background_alpha 0.627", "cl_hud_radar_map_additive 1", "cl_hud_radar_blur_background 1",
    ]);
    const n = normalizeRadar({ ...DEFAULT_RADAR, scale: 0.1, iconScaleMin: 3, hudScale: 0.1 });
    expect([n.scale, n.iconScaleMin, n.hudScale]).toEqual([0.25, 1.25, 0.8]);
    expect(RADAR_PRESETS.length).toBeGreaterThanOrEqual(3);
  });
  it("models centring, rotation and shape", () => {
    const p = { x: 80, y: 20 };
    const centred = radarPreview(DEFAULT_RADAR, p, 90);
    expect([centred.arrowX, centred.arrowY]).toEqual([0, 0]);
    expect(centred.mapRotation).toBe(-90);
    expect(centred.arrowRotation).toBe(0);
    const free = radarPreview({ ...DEFAULT_RADAR, alwaysCentered: false, rotate: false, scale: 0.25 }, p, 90);
    expect(free.arrowX).toBeGreaterThan(0);
    expect(free.arrowY).toBeLessThan(0);
    expect(free.mapRotation).toBe(0);
    expect(free.arrowRotation).toBe(90);
    expect(radarPreview(DEFAULT_RADAR, p, 0, true).square).toBe(true);
    expect(radarPreview({ ...DEFAULT_RADAR, squareWithScoreboard: false }, p, 0, true).square).toBe(false);
    expect(radarPreview({ ...DEFAULT_RADAR, hudScale: 1.3 }, p, 0).panel).toBeGreaterThan(centred.panel);
    expect(radarPreview({ ...DEFAULT_RADAR, scale: 0.25, iconScaleMin: 0.9 }, p, 0).iconScale).toBe(0.9);
  });
});

describe("audio", () => {
  it("lists only verified cvars with defaults", () => {
    const cmds = audioCommands(DEFAULT_AUDIO);
    expect(cmds).toHaveLength(AUDIO_SETTINGS.length);
    expect(cmds).toContain("snd_headphone_eq 0");
    expect(cmds).toContain("snd_spatialize_lerp 0");
    expect(cmds).toContain("snd_steamaudio_enable_perspective_correction 0");
    expect(cmds).toContain("snd_roundend_volume 0.16");
    expect(cmds.some((c) => /^(snd_musicvolume_multiplier|voice_scale|voice_enable|snd_mixahead)/.test(c))).toBe(false);
  });
  it("can output only changes and clamps bad input", () => {
    expect(audioCommands(DEFAULT_AUDIO, true)).toEqual([]);
    expect(audioCommands({ ...DEFAULT_AUDIO, eq: 2, voipvolume: 9, isolation: -3, mutefriends: 7 }, true)).toEqual(["snd_headphone_eq 2", "snd_voipvolume 2"]);
  });
});
