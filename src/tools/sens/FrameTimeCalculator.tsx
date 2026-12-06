"use client";
import { useState } from "react";
import { NumberField, ResultRow } from "@/components/client-ui";
import { REFRESH_RATES, fpsFromMs, frameTimeMs, framesPerRefresh, refreshTable, tickIntervalMs } from "./frametime.logic";
import { fmt } from "./sens.logic";
import { Chips, Note, Problem, Stat, n, useComplete, useSensValue, type Num } from "./shared";

export default function FrameTimeCalculator() {
  const [fpsIn, setFpsIn] = useSensValue("fps", 300);
  const [msIn, setMsIn] = useState<Num>("");
  const [src, setSrc] = useState<"fps" | "ms">("fps");
  const [hz, setHz] = useSensValue("hz", 240);
  const fps = src === "fps" ? n(fpsIn) : fpsFromMs(n(msIn)) ?? NaN;
  const ms = frameTimeMs(fps);
  const h = n(hz);
  const fpr = framesPerRefresh(fps, h);
  const interval = frameTimeMs(h);
  const rows = refreshTable(fps);
  const tick = tickIntervalMs() as number;
  const done = useComplete("cs2-frame-time-calculator", ms !== null);
  const fpsShown: Num = src === "fps" ? fpsIn : Number.isFinite(fps) ? Number(fmt(fps, 2)) : "";
  const msShown: Num = src === "ms" ? msIn : ms !== null ? Number(fmt(ms, 3)) : "";
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="min-w-0">
          <NumberField id="ft-fps" label="Frames per second" value={fpsShown} onChange={(v) => { setSrc("fps"); setFpsIn(v); }} min={1} max={5000} suffix="FPS" />
          <Chips label="Common frame rates" values={[144, 240, 300, 400]} onPick={(v) => { setSrc("fps"); setFpsIn(v); }} />
        </div>
        <NumberField id="ft-ms" label="Frame time" value={msShown} onChange={(v) => { setSrc("ms"); setMsIn(v); }} min={0.1} max={1000} suffix="ms" hint="Edit either field; the other follows." />
        <div className="min-w-0">
          <label className="label" htmlFor="ft-hz">Monitor refresh rate</label>
          <select id="ft-hz" className="select" value={h} onChange={(e) => setHz(Number(e.target.value))}>
            {!REFRESH_RATES.includes(h as (typeof REFRESH_RATES)[number]) && <option value={h}>{Number.isFinite(h) ? `${h} Hz` : "Choose"}</option>}
            {REFRESH_RATES.map((r) => <option key={r} value={r}>{r} Hz</option>)}
          </select>
        </div>
      </div>
      {ms === null && <Problem>Enter a frame rate or a frame time greater than 0.</Problem>}
      <div className="mt-6" aria-live="polite">
        {ms !== null && fpr !== null && interval !== null && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat accent label="Frame time" value={`${fmt(ms, 3)} ms`} sub={`at ${fmt(fps, 2)} FPS`} />
              <Stat label={`Refresh interval at ${fmt(h, 0)} Hz`} value={`${fmt(interval, 3)} ms`} sub="time each refresh stays on screen" />
              <Stat label="Frames per refresh" value={fmt(fpr, 2)} sub={fpr >= 1 ? "rendered during each refresh" : `each frame spans about ${fmt(1 / fpr, 2)} refreshes`} />
            </div>
            <div className="mt-4">
              <ResultRow label="Frames rendered per 64-tick server tick (15.625 ms)" value={fmt(tick / ms, 2)} />
              <ResultRow label="Frame time minus refresh interval" value={`${ms - interval >= 0 ? "+" : ""}${fmt(ms - interval, 3)} ms`} />
            </div>
            <div className="table-wrap mt-4">
              <table className="table">
                <caption className="sr-only">Refresh interval and frames per refresh for common refresh rates</caption>
                <thead><tr><th scope="col">Refresh rate</th><th scope="col">Refresh interval</th><th scope="col">Frames per refresh</th><th scope="col">At {fmt(fps, 0)} FPS</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.hz} className={r.hz === h ? "bg-ink-2" : undefined}>
                      <th scope="row" className="mono whitespace-nowrap text-left font-semibold text-silver">{r.hz} Hz{r.hz === h ? " (yours)" : ""}</th>
                      <td className="mono whitespace-nowrap">{fmt(r.intervalMs, 3)} ms</td>
                      <td className="mono">{fmt(r.framesPerRefresh, 2)}</td>
                      <td className="min-w-[14rem] text-mute">{r.relation === "equal" ? "One new frame for every refresh." : r.relation === "above" ? "More frames than refreshes: every refresh has a new frame available." : `Fewer frames than refreshes: each frame is shown for about ${fmt(r.refreshesPerFrame, 2)} refreshes.`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <Note>These are averages from arithmetic. Real frame times vary from frame to frame, and this calculator does not measure your PC or estimate input lag.</Note>
    </div>
  );
}
