"use client";
import { CopyButton, NumberField } from "@/components/client-ui";
import { BAND_TEXT, cm360, convertDpi, edpi, fmt, sensCommand, speedBand } from "./sens.logic";
import { Chips, Note, Problem, Stat, n, useComplete, useSensValue } from "./shared";

const DPIS = [400, 800, 1600, 3200];

export default function EdpiCalculator() {
  const [dpi, setDpi] = useSensValue("dpi", 800);
  const [sens, setSens] = useSensValue("cs2", 1.5);
  const d = n(dpi), s = n(sens);
  const e = edpi(d, s);
  const cm = cm360(d, s);
  const band = cm !== null ? speedBand(cm) : null;
  const done = useComplete("edpi-calculator", e !== null);
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <NumberField id="edpi-dpi" label="Mouse DPI" value={dpi} onChange={setDpi} min={50} max={64000} step={50} hint="Set in your mouse software (also called CPI)." />
          <Chips label="Common DPI values" values={DPIS} onPick={setDpi} />
        </div>
        <NumberField id="edpi-sens" label="CS2 sensitivity" value={sens} onChange={setSens} min={0.01} max={100} hint="The in-game Mouse Sensitivity / sensitivity command value." />
      </div>
      {e === null && <Problem>Enter a DPI and a sensitivity greater than 0.</Problem>}
      <div className="mt-6" aria-live="polite">
        {e !== null && cm !== null && band && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat accent label="eDPI" value={fmt(e, 1)} sub={`${fmt(d, 0)} × ${fmt(s, 4)}`} />
              <Stat label="Distance per 360°" value={`${fmt(cm, 1)} cm`} sub={`${fmt(cm / 2.54, 1)} in`} />
              <Stat label="Speed band" value={BAND_TEXT[band].label} sub="by distance, see below" />
            </div>
            <p className="mt-4 text-sm leading-relaxed text-mute"><strong className="text-silver">{BAND_TEXT[band].label} sensitivity.</strong> {BAND_TEXT[band].note}</p>
            <h3 className="mt-6 text-sm font-semibold text-silver">The same eDPI at other DPI settings</h3>
            <div className="table-wrap mt-2">
              <table className="table">
                <thead><tr><th scope="col">DPI</th><th scope="col">Sensitivity</th><th scope="col">eDPI</th><th scope="col"><span className="sr-only">Copy</span></th></tr></thead>
                <tbody>
                  {DPIS.map((x) => {
                    const ns = convertDpi(d, s, x) as number;
                    return (
                      <tr key={x}>
                        <td className="mono">{x}</td>
                        <td className="mono">{fmt(ns, 4)}</td>
                        <td className="mono">{fmt(e, 1)}</td>
                        <td className="text-right"><CopyButton value={sensCommand(ns, 4)} label="Copy command" /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <Note>The bands describe physical distance only. They are not statistics about any group of players and none of them is “correct”.</Note>
    </div>
  );
}
