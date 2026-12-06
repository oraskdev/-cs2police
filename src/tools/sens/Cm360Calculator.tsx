"use client";
import { useState } from "react";
import { CopyButton, NumberField, ResultRow } from "@/components/client-ui";
import { CS2_YAW, cm360, degPerCm, edpi, fmt, isPos, sensCommand, sensFromCm360 } from "./sens.logic";
import { Note, Problem, Segmented, Stat, n, useComplete, useSensValue, type Num } from "./shared";

type Mode = "forward" | "reverse";
type Unit = "cm" | "in";

export default function Cm360Calculator() {
  const [mode, setMode] = useState<Mode>("forward");
  const [unit, setUnit] = useState<Unit>("cm");
  const [dpi, setDpi] = useSensValue("dpi", 800);
  const [sens, setSens] = useSensValue("cs2", 1.5);
  const [target, setTarget] = useSensValue("cm360", 40);
  const [yaw, setYaw] = useState<Num>(CS2_YAW);
  const d = n(dpi), y = n(yaw);
  const targetCm = unit === "cm" ? n(target) : n(target) * 2.54;
  const s = mode === "forward" ? n(sens) : sensFromCm360(d, targetCm, y) ?? NaN;
  const cm = cm360(d, s, y);
  const e = edpi(d, s);
  const dpc = degPerCm(d, s, y);
  const done = useComplete("cm-360-calculator", cm !== null);
  const cmd = isPos(s) ? sensCommand(s) : "";
  return (
    <div {...done}>
      <Segmented label="Calculation mode" value={mode} onChange={setMode} options={[{ value: "forward", label: "DPI + sensitivity → cm/360" }, { value: "reverse", label: "Target cm/360 → sensitivity" }]} />
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <NumberField id="cm-dpi" label="Mouse DPI" value={dpi} onChange={setDpi} min={50} max={64000} step={50} />
        {mode === "forward" ? (
          <NumberField id="cm-sens" label="CS2 sensitivity" value={sens} onChange={setSens} min={0.01} max={100} />
        ) : (
          <div className="min-w-0">
            <NumberField id="cm-target" label={`Target distance per 360° (${unit})`} value={target} onChange={setTarget} min={1} max={500} suffix={unit} />
            <div className="mt-2"><Segmented label="Distance unit" value={unit} onChange={setUnit} options={[{ value: "cm", label: "Centimetres" }, { value: "in", label: "Inches" }]} /></div>
          </div>
        )}
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-mute">Advanced: m_yaw</summary>
        <div className="mt-3 max-w-xs">
          <NumberField id="cm-yaw" label="m_yaw (degrees per count at sensitivity 1)" value={yaw} onChange={setYaw} min={0.001} max={1} step={0.001} hint="CS2 default is 0.022. Leave it unless you have changed it." />
        </div>
      </details>
      {cm === null && <Problem>Enter values greater than 0 in every field.</Problem>}
      <div className="mt-6" aria-live="polite">
        {cm !== null && e !== null && dpc !== null && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {mode === "forward"
                ? <Stat accent label="cm / 360°" value={`${fmt(cm, 2)} cm`} sub="mouse travel for one full turn" />
                : <Stat accent label="CS2 sensitivity" value={fmt(s, 3)} sub={`for ${fmt(cm, 2)} cm per 360°`} />}
              <Stat label="in / 360°" value={`${fmt(cm / 2.54, 2)} in`} sub={mode === "reverse" ? `${fmt(cm, 2)} cm` : "same distance in inches"} />
              <Stat label="eDPI" value={fmt(e, 1)} sub="DPI × sensitivity" />
            </div>
            <div className="mt-4">
              {mode === "reverse" && (
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink p-3">
                  <code className="mono min-w-0 break-all text-silver">{cmd}</code>
                  <CopyButton value={cmd} label="Copy command" />
                </div>
              )}
              <ResultRow label="Distance for a 180° turn" value={`${fmt(cm / 2, 2)} cm`} />
              <ResultRow label="Distance for a 90° turn" value={`${fmt(cm / 4, 2)} cm`} />
              <ResultRow label="Degrees turned per cm" value={`${fmt(dpc, 2)}°`} />
              <ResultRow label="Degrees per mouse count" value={`${fmt(y * s, 5)}°`} />
            </div>
          </>
        )}
      </div>
      <Note>Assumes raw mouse input with no acceleration. Scoped weapons turn more slowly; see the zoom sensitivity calculator.</Note>
    </div>
  );
}
