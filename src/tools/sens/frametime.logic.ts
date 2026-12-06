/** Frame-time and refresh-rate maths. Pure functions. */

export const REFRESH_RATES = [60, 120, 144, 240, 360, 480, 540] as const;

function pos(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

/** Milliseconds per frame at a frame rate (also the refresh interval for a rate in Hz). */
export function frameTimeMs(fps: number): number | null {
  return pos(fps) ? 1000 / fps : null;
}

/** Frames per second for a frame time in milliseconds. */
export function fpsFromMs(ms: number): number | null {
  return pos(ms) ? 1000 / ms : null;
}

/** Average number of frames the game renders during one monitor refresh. */
export function framesPerRefresh(fps: number, hz: number): number | null {
  return pos(fps) && pos(hz) ? fps / hz : null;
}

/** Milliseconds saved per frame when going from one frame rate to another (negative = slower). */
export function msSaved(fromFps: number, toFps: number): number | null {
  const a = frameTimeMs(fromFps);
  const b = frameTimeMs(toFps);
  return a === null || b === null ? null : a - b;
}

export type RefreshRow = {
  hz: number;
  intervalMs: number;
  framesPerRefresh: number;
  /** Share of rendered frames that can be shown as a whole refresh, 0–1. */
  shownShare: number;
  /** Average number of refreshes each rendered frame stays on screen (≥ 1 when FPS < Hz). */
  refreshesPerFrame: number;
  relation: "below" | "equal" | "above";
};

export function refreshRow(fps: number, hz: number): RefreshRow | null {
  const fpr = framesPerRefresh(fps, hz);
  const interval = frameTimeMs(hz);
  if (fpr === null || interval === null) return null;
  const relation = Math.abs(fpr - 1) < 1e-9 ? "equal" : fpr < 1 ? "below" : "above";
  return { hz, intervalMs: interval, framesPerRefresh: fpr, shownShare: Math.min(1, 1 / fpr), refreshesPerFrame: 1 / fpr, relation };
}

export function refreshTable(fps: number, rates: readonly number[] = REFRESH_RATES): RefreshRow[] {
  const out: RefreshRow[] = [];
  for (const hz of rates) { const r = refreshRow(fps, hz); if (r) out.push(r); }
  return out;
}

/** Frames rendered in one server tick interval (CS2 simulates at 64 ticks per second). */
export const CS2_TICK_RATE = 64;
export function tickIntervalMs(tickRate: number = CS2_TICK_RATE): number | null {
  return frameTimeMs(tickRate);
}
