"use client";
import { useState } from "react";
import { CopyButton, NumberField, ResultRow } from "@/components/client-ui";
import { cm360, fmt } from "./sens.logic";
import { ZOOM_LEVELS, focalMatchRatio, magnification, ratioForScopedCm360, scopedCm360, scopedSens, zoomMultiplier } from "./zoom.logic";
import { Chips, Note, Problem, Stat, n, useComplete, useSensValue } from "./shared";

export default function ZoomCalculator() {
  const [dpi, setDpi] = useSensValue("dpi", 800);
  const [sens, setSens] = useSensValue("cs2", 1.5);
  const [ratio, setRatio] = useSensValue("zoom", 1);
  const [level, setLevel] = useState("awp-1");
  const [target, setTarget] = useSensValue("zoomCm", 60);
  const d = n(dpi), s = n(sens), r = n(ratio);
  const hip = cm360(d, s);
  const ok = hip !== null && zoomMultiplier(r, 40) !== null;
  const done = useComplete("cs2-zoom-sensitivity-calculator", ok);
  const lv = ZOOM_LEVELS.find((z) => z.id === level) ?? ZOOM_LEVELS[0];
  const solved = ratioForScopedCm360(d, s, lv.fov, n(target));
  const focal = focalMatchRatio(40) as number;
  const firstScoped = scopedCm360(d, s, r, 40);
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField id="zm-dpi" label="Mouse DPI" value={dpi} onChange={setDpi} min={50} max={64000} step={50} />
        <NumberField id="zm-sens" label="CS2 sensitivity" value={sens} onChange={setSens} min={0.01} max={100} />
        <div className="min-w-0">
          <NumberField id="zm-ratio" label="zoom_sensitivity_ratio" value={ratio} onChange={setRatio} min={0.01} max={10} step={0.01} hint="In-game: Zoom Sensitivity Multiplier. Default 1." />
          <Chips label="Reference ratios" values={[1, Math.round(focal * 1e6) / 1e6]} onPick={setRatio} format={(v) => (v === 1 ? "Default 1.0" : `Focal match ${v}`)} />
        </div>
      </div>
      {!ok && <Problem>Enter a DPI, a sensitivity and a zoom ratio, all greater than 0.</Problem>}
      <div className="mt-6" aria-live="polite">
        {ok && hip !== null && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Hipfire" value={`${fmt(hip, 1)} cm`} sub="per 360°, unscoped" />
              <Stat accent label="AWP / SSG 1st zoom" value={firstScoped !== null ? `${fmt(firstScoped, 1)} cm` : "–"} sub={`per 360°, ${fmt(firstScoped !== null ? firstScoped / hip : NaN, 2)}× hipfire distance`} />
              <Stat label="Scoped multiplier" value={`× ${fmt(zoomMultiplier(r, 40) as number, 4)}`} sub={`${fmt(r, 4)} × 40 ÷ 90`} />
            </div>
            <div className="table-wrap mt-4">
              <table className="table">
                <caption className="sr-only">Scoped sensitivity for each CS2 zoom level</caption>
                <thead><tr><th scope="col">Weapon</th><th scope="col">Zoom</th><th scope="col">FOV</th><th scope="col">Magnification</th><th scope="col">Effective sens</th><th scope="col">cm / 360°</th></tr></thead>
                <tbody>
                  {ZOOM_LEVELS.map((z) => (
                    <tr key={z.id}>
                      <th scope="row" className="whitespace-nowrap text-left font-semibold text-silver">{z.weapon}</th>
                      <td className="whitespace-nowrap">{z.level}</td>
                      <td className="mono">{z.fov}°</td>
                      <td className="mono">{fmt(magnification(z.fov) as number, 2)}×</td>
                      <td className="mono">{fmt(scopedSens(s, r, z.fov) as number, 4)}</td>
                      <td className="mono">{fmt(scopedCm360(d, s, r, z.fov) as number, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink p-3">
              <code className="mono min-w-0 break-all text-silver">{`zoom_sensitivity_ratio ${fmt(r, 6)}`}</code>
              <CopyButton value={`zoom_sensitivity_ratio ${fmt(r, 6)}`} label="Copy command" />
            </div>

            <h3 className="mt-8 text-sm font-semibold text-silver">Find the ratio for a scoped distance you want</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="label" htmlFor="zm-level">Zoom level</label>
                <select id="zm-level" className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
                  {ZOOM_LEVELS.map((z) => <option key={z.id} value={z.id}>{`${z.weapon}, ${z.level} (${z.fov}°)`}</option>)}
                </select>
              </div>
              <NumberField id="zm-target" label="Target scoped cm / 360°" value={target} onChange={setTarget} min={1} max={2000} suffix="cm" />
            </div>
            {solved !== null ? (
              <div className="mt-3">
                <ResultRow label="zoom_sensitivity_ratio needed" value={fmt(solved, 4)} copy={`zoom_sensitivity_ratio ${fmt(solved, 4)}`} />
                <ResultRow label="Ratio that keeps hipfire cm/360 while scoped" value={fmt(90 / lv.fov, 4)} />
                <ResultRow label="Focal-length match for this zoom level" value={fmt(focalMatchRatio(lv.fov) as number, 6)} />
              </div>
            ) : <Problem>Enter a target distance greater than 0.</Problem>}
          </>
        )}
      </div>
      <Note>One ratio applies to every scoped weapon and both zoom levels, so a ratio solved for one zoom level changes the others too. The table shows the result for all of them.</Note>
    </div>
  );
}
