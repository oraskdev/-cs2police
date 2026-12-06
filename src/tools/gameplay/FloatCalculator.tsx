"use client";
import { useMemo, useState } from "react";
import { EXTERIORS, exteriorOf, formatFloat, maxAverageFor, possibleExteriors, tradeUp, type TradeInput } from "./float.logic";
import { SectionTitle, useCompleteOnce } from "./ui";

const SLUG = "cs2-float-calculator";
type Row = { float: string; min: string; max: string };
const blank = (): Row => ({ float: "", min: "0", max: "1" });
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));
const BAND_COLORS = ["#4ade80", "#a3e635", "#fbbf24", "#fb923c", "#ff6b6b"];

function WearBar({ value, min = 0, max = 1 }: { value: number | null; min?: number; max?: number }) {
  const W = 600, H = 54;
  const label = value === null ? "Wear scale from 0 to 1 with the five exterior bands" : `Wear scale: float ${formatFloat(value)} falls in ${exteriorOf(value)?.name}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block h-auto w-full" role="img" aria-label={label}>
      {EXTERIORS.map((e, i) => (
        <g key={e.id}>
          <rect x={e.min * W} y={14} width={(e.max - e.min) * W - 2} height={16} rx={3} fill={BAND_COLORS[i]} opacity={e.max <= min || e.min >= max ? 0.2 : 0.9} />
          <text x={((e.min + e.max) / 2) * W} y={48} textAnchor="middle" fontSize="13" fill="#a3b3cc">{e.id}</text>
        </g>
      ))}
      {value !== null && <path d={`M${value * W - 6} 2 L${value * W + 6} 2 L${value * W} 13 Z`} fill="#e6edf7" />}
      {value !== null && <rect x={value * W - 1} y={12} width={2} height={20} fill="#e6edf7" />}
    </svg>
  );
}

export default function FloatCalculator() {
  const [single, setSingle] = useState("");
  const [count, setCount] = useState<10 | 5>(10);
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 10 }, blank));
  const [outMin, setOutMin] = useState("0");
  const [outMax, setOutMax] = useState("1");
  const [paste, setPaste] = useState("");
  const complete = useCompleteOnce(SLUG);

  const f = num(single);
  const ext = single.trim() === "" ? null : exteriorOf(f);
  const active = rows.slice(0, count);
  const filled = active.filter((r) => r.float.trim() !== "").length;
  const result = useMemo(() => {
    if (filled < count) return null;
    const inputs: TradeInput[] = active.map((r) => ({ float: num(r.float), min: num(r.min), max: num(r.max) }));
    return tradeUp(inputs, num(outMin), num(outMax), count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, count, outMin, outMax, filled]);
  const oMin = num(outMin), oMax = num(outMax);
  const outOk = Number.isFinite(oMin) && Number.isFinite(oMax) && oMin >= 0 && oMax <= 1 && oMin < oMax;

  function setRow(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  }
  function applyPaste() {
    const values = paste.split(/[\s;]+|,(?=\s)|\n/).map((s) => s.trim()).filter(Boolean).slice(0, count);
    if (values.length === 0) return;
    setRows((rs) => rs.map((r, n) => (n < values.length ? { ...r, float: values[n] } : r)));
    setPaste("");
  }

  return (
    <div>
      <SectionTitle>Float to exterior</SectionTitle>
      <label className="label" htmlFor="fl-single">Float value (0 to 1)</label>
      <input id="fl-single" className="input mono" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0.0712345" value={single} onChange={(e) => setSingle(e.target.value)} onBlur={() => ext && complete()} aria-describedby="fl-single-out" aria-invalid={single.trim() !== "" && !ext} />
      <div id="fl-single-out" className="mt-3" aria-live="polite">
        {single.trim() === "" ? <p className="text-sm text-dim">Paste the float shown when you inspect the item in game.</p>
          : !ext ? <p className="text-sm text-danger" role="alert">A float is a number from 0 to 1, for example 0.0712.</p>
          : <p className="text-silver"><span className="badge badge-blue mr-2">{ext.id}</span><span className="font-semibold">{ext.name}</span> <span className="text-sm text-mute">(band {ext.min.toFixed(2)}–{ext.max.toFixed(2)}; {(((f - ext.min) / (ext.max - ext.min)) * 100).toFixed(1)}% of the way from the clean end to the worn end)</span></p>}
      </div>
      <WearBar value={ext ? f : null} />
      <div className="table-wrap mt-3">
        <table className="table">
          <caption className="sr-only">Exterior names and their float ranges</caption>
          <thead><tr><th scope="col">Exterior</th><th scope="col">Float range</th></tr></thead>
          <tbody>{EXTERIORS.map((e) => <tr key={e.id}><td>{e.name} ({e.id})</td><td className="mono">{e.min.toFixed(2)} ≤ float {e.id === "BS" ? "≤" : "<"} {e.max.toFixed(2)}</td></tr>)}</tbody>
        </table>
      </div>

      <SectionTitle>Trade Up Contract output float</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="fl-count">Contract</label>
          <select id="fl-count" className="select" value={count} onChange={(e) => setCount(Number(e.target.value) as 10 | 5)}>
            <option value={10}>Standard: 10 inputs</option>
            <option value={5}>Covert to knife or gloves: 5 inputs</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="fl-omin">Output skin minimum float</label>
          <input id="fl-omin" className="input mono" inputMode="decimal" value={outMin} onChange={(e) => setOutMin(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="fl-omax">Output skin maximum float</label>
          <input id="fl-omax" className="input mono" inputMode="decimal" value={outMax} onChange={(e) => setOutMax(e.target.value)} />
        </div>
      </div>
      <p className="hint">Every skin has its own float range (many are 0.00–1.00, others such as 0.06–0.80 are capped). The range is shown on the item’s inspect details and on community item databases. Leave 0 and 1 if the skin is uncapped.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="fl-paste">Paste {count} floats at once (optional)</label>
          <input id="fl-paste" className="input mono" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="0.012 0.034 0.051 …" autoComplete="off" spellCheck={false} />
        </div>
        <button type="button" className="btn btn-ghost" onClick={applyPaste}>Fill rows</button>
      </div>

      <div className="mt-4 grid gap-2">
        <div className="grid grid-cols-[1.6rem_minmax(0,1fr)_4.6rem_4.6rem] gap-2 text-xs font-semibold text-dim" aria-hidden="true">
          <span>#</span><span>Input float</span><span>Skin min</span><span>Skin max</span>
        </div>
        {active.map((r, i) => (
          <div key={i} className="grid grid-cols-[1.6rem_minmax(0,1fr)_4.6rem_4.6rem] items-center gap-2">
            <span className="mono text-sm text-dim">{i + 1}</span>
            <div><label className="sr-only" htmlFor={`fl-f${i}`}>Input {i + 1} float</label><input id={`fl-f${i}`} className="input mono" inputMode="decimal" autoComplete="off" value={r.float} onChange={(e) => setRow(i, { float: e.target.value })} onBlur={() => result?.ok && complete()} /></div>
            <div><label className="sr-only" htmlFor={`fl-n${i}`}>Input {i + 1} skin minimum float</label><input id={`fl-n${i}`} className="input mono !px-2" inputMode="decimal" value={r.min} onChange={(e) => setRow(i, { min: e.target.value })} /></div>
            <div><label className="sr-only" htmlFor={`fl-x${i}`}>Input {i + 1} skin maximum float</label><input id={`fl-x${i}`} className="input mono !px-2" inputMode="decimal" value={r.max} onChange={(e) => setRow(i, { max: e.target.value })} /></div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, min: rs[0].min, max: rs[0].max })))}>Copy row 1’s range to all rows</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows(Array.from({ length: 10 }, blank))}>Clear inputs</button>
      </div>

      <div className="mt-5 rounded-xl border border-line bg-ink-2 p-4" aria-live="polite">
        {!result ? <p className="text-sm text-dim">Enter all {count} input floats ({filled} of {count} so far).</p>
          : !result.ok ? <p className="text-sm text-danger" role="alert">{result.error}</p>
          : (
            <>
              <p className="text-sm text-mute">Output float (current method)</p>
              <p className="mono text-3xl font-semibold text-silver break-all">{formatFloat(result.output, 9)}</p>
              <p className="mt-1 text-silver"><span className="badge badge-blue mr-2">{result.outputExterior.id}</span>{result.outputExterior.name}</p>
              <p className="mt-3 text-sm text-mute break-words">{formatFloat(oMin, 2)} + {formatFloat(result.avgNormalized)} × ({formatFloat(oMax, 2)} − {formatFloat(oMin, 2)}) = {formatFloat(result.output)}, where {formatFloat(result.avgNormalized)} is the average of each input’s position inside its own range.</p>
              <p className="mt-2 text-sm text-mute break-words">Legacy method (before 22 Oct 2025), for comparison: raw average {formatFloat(result.avgRaw)} gives <span className="mono text-silver">{formatFloat(result.legacyOutput)}</span> ({result.legacyExterior.name}).{Math.abs(result.output - result.legacyOutput) < 1e-9 ? " Identical here because every input has the full 0–1 range." : ""}</p>
            </>
          )}
      </div>
      <WearBar value={result?.ok ? result.output : null} min={outOk ? oMin : 0} max={outOk ? oMax : 1} />

      {outOk && (
        <>
          <h3 className="mb-2 mt-5 text-base font-semibold text-silver">Average needed for each exterior</h3>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Highest average normalised input float that still produces each exterior for this output skin</caption>
              <thead><tr><th scope="col">Output exterior</th><th scope="col">Average input position must be below</th></tr></thead>
              <tbody>
                {possibleExteriors(oMin, oMax).map((e) => {
                  const m = maxAverageFor(e.max, oMin, oMax);
                  return <tr key={e.id}><td>{e.name} or better</td><td className="mono">{m === null ? "not reachable" : m >= 1 ? "any inputs" : `${(m * 100).toFixed(2)}% (${formatFloat(m)})`}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="hint mt-4">
        <span className="badge badge-warn mr-2">Community-measured</span>
        Valve has never published the trade-up float formula. The current method (each input normalised inside its own float range) is what players measured after the 22 October 2025 update; the release notes for that update only announce the five-Covert contract. Treat the last digits as an estimate and expect small rounding differences in game. This tool shows wear only: no prices, odds or profit.
      </p>
    </div>
  );
}
