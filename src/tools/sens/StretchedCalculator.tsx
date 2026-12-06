"use client";
import { NumberField, ResultRow } from "@/components/client-ui";
import { COMMON_RESOLUTIONS, stretchInfo, type StretchInfo } from "./resolution.logic";
import { fmt } from "./sens.logic";
import { Note, Problem, Stat, n, useComplete, useSensValue } from "./shared";

const RENDER_PRESETS: [number, number][] = [...COMMON_RESOLUTIONS["4:3"].slice(0, 4), ...COMMON_RESOLUTIONS["5:4"], [1440, 900], [1680, 1050]];
const MONITOR_PRESETS: [number, number][] = [[1920, 1080], [2560, 1440], [3840, 2160]];

/** One schematic monitor: `share` of its width shows the image, drawn with horizontal scale `k`. */
function Screen({ title, sub, share, k, edge, label }: { title: string; sub: string; share: number; k: number; edge: number; label: string }) {
  const W = 176, H = 99, X = 8, Y = 8;
  const iw = W * share, ix = X + (W - iw) / 2, cx = X + W / 2, cy = Y + H / 2;
  const cols = 8;
  return (
    <figure className="min-w-0 rounded-xl border border-line bg-ink-2 p-3">
      <svg viewBox="0 0 192 115" className="h-auto w-full" role="img" aria-label={label}>
        <rect x={X} y={Y} width={W} height={H} rx="3" fill="#05080d" stroke="#2a3f63" />
        <rect x={ix} y={Y} width={iw} height={H} fill="#14233a" />
        {edge > 0 && (
          <>
            <rect x={ix} y={Y} width={iw * edge} height={H} fill="#428dff" opacity="0.28" />
            <rect x={ix + iw * (1 - edge)} y={Y} width={iw * edge} height={H} fill="#428dff" opacity="0.28" />
          </>
        )}
        {Array.from({ length: cols + 1 }, (_, i) => (
          <line key={i} x1={ix + (iw * i) / cols} x2={ix + (iw * i) / cols} y1={Y} y2={Y + H} stroke="#6ba6ff" strokeOpacity="0.22" strokeWidth="0.6" />
        ))}
        <line x1={ix} x2={ix + iw} y1={cy + 26} y2={cy + 26} stroke="#6ba6ff" strokeOpacity="0.3" strokeWidth="0.6" />
        {/* schematic player figure: only its width changes */}
        <ellipse cx={cx} cy={cy - 19} rx={5 * k} ry="5" fill="#e6edf7" />
        <rect x={cx - 8 * k} y={cy - 12} width={16 * k} height="22" rx="3" fill="#e6edf7" />
        <rect x={cx - 7 * k} y={cy + 11} width={5.5 * k} height="15" rx="2" fill="#e6edf7" />
        <rect x={cx + 1.5 * k} y={cy + 11} width={5.5 * k} height="15" rx="2" fill="#e6edf7" />
        <line x1={cx - 8 * k} x2={cx + 8 * k} y1={cy + 34} y2={cy + 34} stroke="#fbbf24" strokeWidth="1.4" />
        <line x1={cx - 8 * k} x2={cx - 8 * k} y1={cy + 31} y2={cy + 37} stroke="#fbbf24" strokeWidth="1.4" />
        <line x1={cx + 8 * k} x2={cx + 8 * k} y1={cy + 31} y2={cy + 37} stroke="#fbbf24" strokeWidth="1.4" />
      </svg>
      <figcaption className="mt-2">
        <span className="block text-sm font-semibold text-silver">{title}</span>
        <span className="block text-xs text-dim">{sub}</span>
      </figcaption>
    </figure>
  );
}

function Comparison({ s, render, monitor }: { s: StretchInfo; render: string; monitor: string }) {
  const edge = Math.max(0, (1 - s.barImageShare) / 2);
  return (
    <div className="mt-6">
      <h3 className="text-sm font-semibold text-silver">Visual comparison</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Screen title={`Native ${monitor}`} sub={`${fmt(s.nativeHFov, 1)}° wide. Shaded edges are the view the narrower resolution does not render.`} share={1} k={1} edge={edge}
          label={`Native ${monitor}: the image fills the screen with a ${fmt(s.nativeHFov, 1)} degree horizontal field of view and the figure at normal width.`} />
        <Screen title={`${render} with black bars`} sub={`${fmt(s.hFov, 1)}° wide, image uses ${fmt(s.barImageShare * 100, 1)} % of the screen width. Figure at normal width.`} share={s.barImageShare} k={1} edge={0}
          label={`${render} with black bars: the image covers ${fmt(s.barImageShare * 100, 1)} percent of the screen width with black bars either side and the figure at normal width.`} />
        <Screen title={`${render} stretched`} sub={`${fmt(s.hFov, 1)}° wide, image fills the screen. Figure ${fmt(s.widerPct, 1)} % wider.`} share={1} k={s.stretch} edge={0}
          label={`${render} stretched: the image fills the screen and the figure is drawn ${fmt(s.widerPct, 1)} percent wider.`} />
      </div>
      <p className="hint">Schematic, drawn to the calculated proportions. The yellow bar marks the figure’s on-screen width; heights are identical in all three.</p>
    </div>
  );
}

export default function StretchedCalculator() {
  const [rw, setRw] = useSensValue("strW", 1280);
  const [rh, setRh] = useSensValue("strH", 960);
  const [mw, setMw] = useSensValue("monW", 1920);
  const [mh, setMh] = useSensValue("monH", 1080);
  const s = stretchInfo(n(rw), n(rh), n(mw), n(mh));
  const done = useComplete("cs2-stretched-resolution-calculator", s !== null && s.narrower);
  const render = `${n(rw)}×${n(rh)}`, monitor = `${n(mw)}×${n(mh)}`;
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="label">In-game resolution</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="st-rw" label="Width" value={rw} onChange={setRw} min={1} max={32768} step={1} />
            <NumberField id="st-rh" label="Height" value={rh} onChange={setRh} min={1} max={32768} step={1} />
          </div>
          <div role="group" aria-label="In-game resolution presets" className="mt-2 flex flex-wrap gap-2">
            {RENDER_PRESETS.map(([x, y]) => (
              <button key={`${x}x${y}`} type="button" aria-pressed={n(rw) === x && n(rh) === y} className={`btn btn-sm mono ${n(rw) === x && n(rh) === y ? "btn-primary" : "btn-ghost"}`} onClick={() => { setRw(x); setRh(y); }}>{x}×{y}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="label">Monitor native resolution</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="st-mw" label="Width" value={mw} onChange={setMw} min={1} max={32768} step={1} />
            <NumberField id="st-mh" label="Height" value={mh} onChange={setMh} min={1} max={32768} step={1} />
          </div>
          <div role="group" aria-label="Monitor resolution presets" className="mt-2 flex flex-wrap gap-2">
            {MONITOR_PRESETS.map(([x, y]) => (
              <button key={`${x}x${y}`} type="button" aria-pressed={n(mw) === x && n(mh) === y} className={`btn btn-sm mono ${n(mw) === x && n(mh) === y ? "btn-primary" : "btn-ghost"}`} onClick={() => { setMw(x); setMh(y); }}>{x}×{y}</button>
            ))}
          </div>
        </fieldset>
      </div>
      {s === null && <Problem>Enter widths and heights between 1 and 32768 pixels.</Problem>}
      <div className="mt-6" aria-live="polite">
        {s && !s.narrower && (
          <p className="text-sm text-warn">
            {Math.abs(s.stretch - 1) < 1e-9
              ? "This resolution has the same aspect ratio as the monitor, so nothing is stretched and there are no black bars."
              : "This resolution is wider than the monitor, so it would be letterboxed or squeezed rather than stretched. Choose a narrower in-game resolution such as 4:3, 5:4 or 16:10."}
          </p>
        )}
        {s && s.narrower && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat accent label="Horizontal stretch" value={`${fmt(s.stretch, 3)}×`} sub={`models appear ${fmt(s.widerPct, 1)} % wider`} />
              <Stat label="Horizontal FOV you see" value={`${fmt(s.hFov, 2)}°`} sub={`native would be ${fmt(s.nativeHFov, 2)}° (${fmt(s.fovLost, 2)}° less)`} />
              <Stat label="Pixels rendered" value={`${fmt(s.pixelShare * 100, 1)} %`} sub="of the monitor’s native pixel count" />
            </div>
            <div className="table-wrap mt-4">
              <table className="table">
                <caption className="sr-only">Black bars compared with stretched for this resolution</caption>
                <thead><tr><th scope="col">Property</th><th scope="col">Black bars</th><th scope="col">Stretched</th></tr></thead>
                <tbody>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Horizontal FOV</th><td className="mono">{fmt(s.hFov, 2)}°</td><td className="mono">{fmt(s.hFov, 2)}°</td></tr>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Model width vs native</th><td className="mono">1× (unchanged)</td><td className="mono">{fmt(s.stretch, 3)}×</td></tr>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Screen width used</th><td className="mono">{fmt(s.barImageShare * 100, 1)} % ({fmt(s.barImagePx, 0)} px)</td><td className="mono">100 %</td></tr>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Bar on each side</th><td className="mono">{fmt(s.barPx, 0)} px</td><td className="mono">none</td></tr>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Horizontal on-screen speed</th><td className="mono">1× (unchanged)</td><td className="mono">{fmt(s.stretch, 3)}×</td></tr>
                  <tr><th scope="row" className="text-left font-semibold text-silver">Mouse distance per 360°</th><td>unchanged</td><td>unchanged</td></tr>
                </tbody>
              </table>
            </div>
            <div className="mt-3">
              <ResultRow label="Monitor pixels per rendered pixel (horizontal × vertical)" value={`${fmt(s.pxScaleX, 3)} × ${fmt(s.pxScaleY, 3)}`} />
            </div>
            <Comparison s={s} render={render} monitor={monitor} />
          </>
        )}
      </div>
      <Note>Stretching makes targets wider on screen but they also cross the screen proportionally faster, and the hitboxes in the game world do not change. Whether that helps is personal preference.</Note>
    </div>
  );
}
