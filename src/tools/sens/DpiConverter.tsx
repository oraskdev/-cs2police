"use client";
import { CopyButton, NumberField, ResultRow } from "@/components/client-ui";
import { cm360, convertDpi, edpi, fmt, sensCommand } from "./sens.logic";
import { Chips, Note, Problem, Stat, n, useComplete, useSensValue } from "./shared";

export default function DpiConverter() {
  const [oldDpi, setOldDpi] = useSensValue("dpi", 800);
  const [sens, setSens] = useSensValue("cs2", 1.5);
  const [newDpi, setNewDpi] = useSensValue("newDpi", 1600);
  const a = n(oldDpi), s = n(sens), b = n(newDpi);
  const out = convertDpi(a, s, b);
  const e = edpi(a, s);
  const cm = cm360(a, s);
  const done = useComplete("mouse-dpi-converter", out !== null);
  const cmd = out !== null ? sensCommand(out, 4) : "";
  const rounded = out !== null ? Math.round(out * 100) / 100 : NaN;
  const cmRounded = out !== null ? cm360(b, rounded) : null;
  return (
    <div {...done}>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField id="dc-old" label="Current DPI" value={oldDpi} onChange={setOldDpi} min={50} max={64000} step={50} />
        <NumberField id="dc-sens" label="Current sensitivity" value={sens} onChange={setSens} min={0.001} max={100} />
        <div className="min-w-0">
          <NumberField id="dc-new" label="New DPI" value={newDpi} onChange={setNewDpi} min={50} max={64000} step={50} />
          <Chips label="Common new DPI values" values={[400, 800, 1600, 3200]} onPick={setNewDpi} />
        </div>
      </div>
      {out === null && <Problem>Enter a current DPI, a sensitivity and a new DPI, all greater than 0.</Problem>}
      <div className="mt-6" aria-live="polite">
        {out !== null && e !== null && cm !== null && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat accent label={`Sensitivity at ${fmt(b, 0)} DPI`} value={fmt(out, 4)} sub={`${fmt(s, 4)} × ${fmt(a, 0)} ÷ ${fmt(b, 0)}`} />
              <Stat label="eDPI (unchanged)" value={fmt(e, 1)} sub="same before and after" />
              <Stat label="Distance per 360°" value={`${fmt(cm, 1)} cm`} sub="unchanged in CS2" />
            </div>
            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink p-3">
                <code className="mono min-w-0 break-all text-silver">{cmd}</code>
                <CopyButton value={cmd} label="Copy command" />
              </div>
              <ResultRow label="Sensitivity multiplier" value={`× ${fmt(a / b, 4)}`} />
              {cmRounded !== null && rounded > 0 && Math.abs(rounded - out) > 1e-9 && (
                <ResultRow label={`If you round to ${fmt(rounded, 2)}`} value={`${fmt(cmRounded, 1)} cm per 360° (${cmRounded >= cm ? "+" : ""}${fmt(((cmRounded - cm) / cm) * 100, 2)} %)`} />
              )}
            </div>
          </>
        )}
      </div>
      <Note>Works for any game whose sensitivity scales linearly (CS2, Valorant, Apex Legends, Overwatch 2, Fortnite). It does not apply to PUBG’s exponential slider. Your Windows desktop pointer speed will change with DPI; this only keeps in-game turning the same.</Note>
    </div>
  );
}
