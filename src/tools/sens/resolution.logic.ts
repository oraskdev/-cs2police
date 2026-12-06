/** Resolution, aspect-ratio, stretched-resolution and FOV maths. Pure functions. */

export const BASE_ASPECT = 4 / 3;
/** CS2 horizontal FOV on a 4:3 image. Wider images keep the same vertical FOV (Hor+). */
export const BASE_HFOV = 90;
export const REF_W = 1920;
export const REF_H = 1080;

const RAD = Math.PI / 180;

export function isDim(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 32768;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a;
}

export type AspectFamily = { id: string; label: string; value: number };

export const ASPECT_FAMILIES: AspectFamily[] = [
  { id: "5:4", label: "5:4", value: 5 / 4 },
  { id: "4:3", label: "4:3", value: 4 / 3 },
  { id: "16:10", label: "16:10", value: 16 / 10 },
  { id: "16:9", label: "16:9", value: 16 / 9 },
  { id: "21:9", label: "21:9 (ultrawide)", value: 64 / 27 },
];

/** Widely available display modes per aspect family. Which ones your game lists depends on your monitor and GPU. */
export const COMMON_RESOLUTIONS: Record<string, [number, number][]> = {
  "5:4": [[1280, 1024]],
  "4:3": [[1024, 768], [1152, 864], [1280, 960], [1440, 1080], [1600, 1200], [1920, 1440]],
  "16:10": [[1280, 800], [1440, 900], [1680, 1050], [1920, 1200], [2560, 1600]],
  "16:9": [[1280, 720], [1600, 900], [1920, 1080], [2560, 1440], [3840, 2160]],
  "21:9": [[2560, 1080], [3440, 1440], [3840, 1600]],
};

export type AspectInfo = {
  width: number;
  height: number;
  /** Exact reduced ratio, e.g. "16:9" or "43:18". */
  exact: string;
  decimal: number;
  /** Nearest common family within 2 %, else null. */
  family: AspectFamily | null;
  pixels: number;
  megapixels: number;
  /** Pixel count relative to 1920×1080 (1 = equal). */
  vs1080: number;
  /** Signed percentage difference in pixel count vs 1920×1080. */
  vs1080Pct: number;
  hFov: number;
  vFov: number;
};

/** Vertical FOV that corresponds to 90° horizontal on 4:3 (≈ 73.74°). */
export function baseVFov(): number {
  return (2 * Math.atan(Math.tan((BASE_HFOV / 2) * RAD) / BASE_ASPECT)) / RAD;
}

/** Hor+ horizontal FOV for a rendered aspect ratio: 2·atan(tan(45°) × aspect ÷ (4/3)). */
export function hFovForAspect(aspect: number): number | null {
  if (!(typeof aspect === "number" && Number.isFinite(aspect) && aspect > 0)) return null;
  return (2 * Math.atan(Math.tan((BASE_HFOV / 2) * RAD) * (aspect / BASE_ASPECT))) / RAD;
}

export function nearestFamily(aspect: number, tolerance = 0.02): AspectFamily | null {
  let best: AspectFamily | null = null;
  let bestErr = Infinity;
  for (const f of ASPECT_FAMILIES) {
    const err = Math.abs(aspect - f.value) / f.value;
    if (err < bestErr) { best = f; bestErr = err; }
  }
  return bestErr <= tolerance ? best : null;
}

export function aspectInfo(width: number, height: number): AspectInfo | null {
  if (!isDim(width) || !isDim(height)) return null;
  const w = Math.round(width);
  const h = Math.round(height);
  const g = gcd(w, h);
  const decimal = w / h;
  const pixels = w * h;
  const vs1080 = pixels / (REF_W * REF_H);
  return {
    width: w,
    height: h,
    exact: `${w / g}:${h / g}`,
    decimal,
    family: nearestFamily(decimal),
    pixels,
    megapixels: pixels / 1e6,
    vs1080,
    vs1080Pct: (vs1080 - 1) * 100,
    hFov: hFovForAspect(decimal) as number,
    vFov: baseVFov(),
  };
}

export type StretchInfo = {
  renderAspect: number;
  monitorAspect: number;
  /** True when the rendered image is narrower than the monitor (the normal stretched case). */
  narrower: boolean;
  /** Horizontal scale applied when the image fills the monitor: monitorAspect ÷ renderAspect. */
  stretch: number;
  /** How much wider everything is drawn, in percent. */
  widerPct: number;
  /** Horizontal FOV rendered at the chosen resolution (same stretched or with black bars). */
  hFov: number;
  /** Horizontal FOV of a native resolution with the monitor's aspect ratio. */
  nativeHFov: number;
  fovLost: number;
  /** Share of the monitor width used by the image with black bars (0–1). */
  barImageShare: number;
  /** Width of each black bar in monitor pixels. */
  barPx: number;
  /** Width of the unstretched image in monitor pixels. */
  barImagePx: number;
  /** Rendered pixels as a share of the monitor's native pixels. */
  pixelShare: number;
  /** Horizontal monitor pixels per rendered pixel when stretched. */
  pxScaleX: number;
  pxScaleY: number;
};

/**
 * A resolution rendered at one aspect ratio and shown on a monitor of another.
 * Scaling to full screen leaves the vertical size alone and multiplies every width by `stretch`.
 */
export function stretchInfo(renderW: number, renderH: number, monitorW: number, monitorH: number): StretchInfo | null {
  if (!isDim(renderW) || !isDim(renderH) || !isDim(monitorW) || !isDim(monitorH)) return null;
  const renderAspect = renderW / renderH;
  const monitorAspect = monitorW / monitorH;
  const stretch = monitorAspect / renderAspect;
  const hFov = hFovForAspect(renderAspect) as number;
  const nativeHFov = hFovForAspect(monitorAspect) as number;
  const barImageShare = Math.min(1, renderAspect / monitorAspect);
  const barImagePx = monitorW * barImageShare;
  return {
    renderAspect,
    monitorAspect,
    narrower: stretch > 1 + 1e-9,
    stretch,
    widerPct: (stretch - 1) * 100,
    hFov,
    nativeHFov,
    fovLost: nativeHFov - hFov,
    barImageShare,
    barPx: (monitorW - barImagePx) / 2,
    barImagePx,
    pixelShare: (renderW * renderH) / (monitorW * monitorH),
    pxScaleX: monitorW / renderW,
    pxScaleY: monitorH / renderH,
  };
}
