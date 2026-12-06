/** Viewmodel generator logic. Ranges/defaults: GameTracking-CS2 convar dump, reviewed 2026-12-06. */
import { cvarLine, snap, type CvarSpec } from "./cfg.logic";

export type ViewmodelState = { fov: number; x: number; y: number; z: number; leftHanded: boolean };

export const VIEWMODEL_SPECS: Record<"fov" | "x" | "y" | "z", CvarSpec> = {
  fov: { name: "viewmodel_fov", label: "Viewmodel FOV", min: 60, max: 68, step: 0.5, def: 60, help: "How wide the weapon camera is. Higher values make the weapon look smaller and further away. It does not change the world field of view." },
  x: { name: "viewmodel_offset_x", label: "Offset X (left / right)", min: -2, max: 2.5, step: 0.1, def: 1, help: "Moves the weapon sideways. Higher values push it towards the edge of the screen." },
  y: { name: "viewmodel_offset_y", label: "Offset Y (near / far)", min: -2, max: 2, step: 0.1, def: 1, help: "Moves the weapon towards or away from the camera." },
  z: { name: "viewmodel_offset_z", label: "Offset Z (down / up)", min: -2, max: 2, step: 0.1, def: -1, help: "Moves the weapon vertically. Lower values drop it towards the bottom of the screen." },
};

export type ViewmodelPreset = { id: string; name: string; presetpos: number | null; note: string; values: Omit<ViewmodelState, "leftHanded"> };

/**
 * viewmodel_presetpos help text in the current build reads: 1:"Desktop", 2:"Classic".
 * "Couch" was deprecated by Valve on 25 April 2024 and is therefore not offered.
 */
export const VIEWMODEL_PRESETS: ViewmodelPreset[] = [
  { id: "desktop", name: "Desktop", presetpos: 1, note: "CS2 default. Equals the default value of each cvar.", values: { fov: 60, x: 1, y: 1, z: -1 } },
  { id: "classic", name: "Classic", presetpos: 2, note: "Weapon pushed to the right edge and lowered, at the widest viewmodel FOV.", values: { fov: 68, x: 2.5, y: 0, z: -1.5 } },
  { id: "centred-low", name: "Compact (custom)", presetpos: null, note: "Not a Valve preset: an example that keeps the weapon small and low. Adjust to taste.", values: { fov: 68, x: 2, y: -2, z: -2 } },
];

export const DEFAULT_VIEWMODEL: ViewmodelState = { ...VIEWMODEL_PRESETS[0].values, leftHanded: false };

export function normalizeViewmodel(s: ViewmodelState): ViewmodelState {
  return { fov: snap(s.fov, VIEWMODEL_SPECS.fov), x: snap(s.x, VIEWMODEL_SPECS.x), y: snap(s.y, VIEWMODEL_SPECS.y), z: snap(s.z, VIEWMODEL_SPECS.z), leftHanded: !!s.leftHanded };
}

export function matchPreset(s: ViewmodelState): ViewmodelPreset | null {
  const n = normalizeViewmodel(s);
  return VIEWMODEL_PRESETS.find((p) => p.values.fov === n.fov && p.values.x === n.x && p.values.y === n.y && p.values.z === n.z) ?? null;
}

export function viewmodelCommands(s: ViewmodelState, includeHand = true): string[] {
  const n = normalizeViewmodel(s);
  const out = [cvarLine("viewmodel_fov", n.fov), cvarLine("viewmodel_offset_x", n.x), cvarLine("viewmodel_offset_y", n.y), cvarLine("viewmodel_offset_z", n.z)];
  if (includeHand) out.push(cvarLine("cl_prefer_lefthanded", n.leftHanded));
  return out;
}

/** One-line form for pasting into the console. */
export function viewmodelOneLiner(s: ViewmodelState): string {
  return viewmodelCommands(s).join("; ");
}

/**
 * Schematic placement for the SVG preview (not a render of the game): returns the weapon anchor in a
 * 320×180 frame plus a size factor. Offsets are mapped linearly so that direction and relative amount are right.
 */
export function previewPlacement(s: ViewmodelState): { cx: number; cy: number; scale: number; mirrored: boolean } {
  const n = normalizeViewmodel(s);
  const side = 205 + n.x * 22; // further right as X grows
  const cx = n.leftHanded ? 320 - side : side;
  const cy = 128 - n.z * 16; // higher on screen as Z grows
  const fovFactor = 1 - ((n.fov - 60) / 8) * 0.14; // wider FOV => smaller weapon
  const depthFactor = 1 - n.y * 0.07; // further away => smaller
  return { cx: Number(cx.toFixed(2)), cy: Number(cy.toFixed(2)), scale: Number((fovFactor * depthFactor).toFixed(4)), mirrored: n.leftHanded };
}
