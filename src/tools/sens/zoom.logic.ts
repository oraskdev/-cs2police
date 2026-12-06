/**
 * CS2 scoped sensitivity.
 * While zoomed the engine scales mouse sensitivity by zoom_sensitivity_ratio × (zoom FOV ÷ 90),
 * where both FOV numbers are the game's 4:3-based horizontal FOV values.
 */
import { CS2_YAW, cm360, isPos } from "./sens.logic";

export const HIP_FOV = 90;

export type ZoomLevel = { id: string; weapon: string; level: string; fov: number };

/** Zoom FOV values from the game's weapon data (same values as CS:GO). */
export const ZOOM_LEVELS: ZoomLevel[] = [
  { id: "awp-1", weapon: "AWP", level: "1st zoom", fov: 40 },
  { id: "awp-2", weapon: "AWP", level: "2nd zoom", fov: 10 },
  { id: "ssg-1", weapon: "SSG 08", level: "1st zoom", fov: 40 },
  { id: "ssg-2", weapon: "SSG 08", level: "2nd zoom", fov: 15 },
  { id: "auto-1", weapon: "SCAR-20 / G3SG1", level: "1st zoom", fov: 40 },
  { id: "auto-2", weapon: "SCAR-20 / G3SG1", level: "2nd zoom", fov: 15 },
  { id: "aug", weapon: "AUG / SG 553", level: "Scope", fov: 45 },
];

function validFov(fov: number): boolean {
  return isPos(fov) && fov < 180;
}

/** Factor applied to hipfire sensitivity while zoomed: ratio × zoomFov / 90. */
export function zoomMultiplier(ratio: number, zoomFov: number, hipFov: number = HIP_FOV): number | null {
  if (!isPos(ratio) || !validFov(zoomFov) || !validFov(hipFov)) return null;
  return (ratio * zoomFov) / hipFov;
}

/** Effective sensitivity while scoped (what you would have to type as `sensitivity` to turn that fast unscoped). */
export function scopedSens(sens: number, ratio: number, zoomFov: number, hipFov: number = HIP_FOV): number | null {
  const m = zoomMultiplier(ratio, zoomFov, hipFov);
  return m === null || !isPos(sens) ? null : sens * m;
}

/** Physical distance for a 360° turn while scoped. */
export function scopedCm360(dpi: number, sens: number, ratio: number, zoomFov: number, yaw: number = CS2_YAW): number | null {
  const s = scopedSens(sens, ratio, zoomFov);
  return s === null ? null : cm360(dpi, s, yaw);
}

/** Linear on-screen magnification of a zoom level relative to hipfire: tan(hip/2) ÷ tan(zoom/2). */
export function magnification(zoomFov: number, hipFov: number = HIP_FOV): number | null {
  if (!validFov(zoomFov) || !validFov(hipFov)) return null;
  const rad = Math.PI / 360;
  return Math.tan(hipFov * rad) / Math.tan(zoomFov * rad);
}

/**
 * The ratio at which sensitivity drops by exactly the magnification, so that a small mouse movement
 * shifts the image by the same on-screen distance scoped and unscoped (focal-length / "0% monitor
 * distance" match). For the 40° zoom this is the well-known 0.818933.
 */
export function focalMatchRatio(zoomFov: number, hipFov: number = HIP_FOV): number | null {
  const mag = magnification(zoomFov, hipFov);
  if (mag === null) return null;
  return hipFov / zoomFov / mag;
}

/** The ratio at which scoped cm/360 equals hipfire cm/360 (ratio × zoomFov/90 = 1). */
export function sameCm360Ratio(zoomFov: number, hipFov: number = HIP_FOV): number | null {
  if (!validFov(zoomFov) || !validFov(hipFov)) return null;
  return hipFov / zoomFov;
}

/** zoom_sensitivity_ratio needed for a chosen scoped cm/360. */
export function ratioForScopedCm360(dpi: number, sens: number, zoomFov: number, targetCm: number): number | null {
  const hip = cm360(dpi, sens);
  if (hip === null || !isPos(targetCm) || !validFov(zoomFov)) return null;
  return (hip / targetCm) * (HIP_FOV / zoomFov);
}
