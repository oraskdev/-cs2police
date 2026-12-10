"use client";
import { useId, useMemo, useRef, useState } from "react";

export type ChartPoint = { t: string; v: number; note?: string };

/**
 * One-series line chart in USD cents (2px line, recessive grid, crosshair + tooltip on hover/focus) with a table view.
 * Plots only the points it is given; with fewer than two points it shows the value instead of a line.
 */
export function ValueChart({ points, label, height = 180, compact = false, locale = "en", labels }: { points: ChartPoint[]; label: string; height?: number; compact?: boolean; locale?: string; labels?: { table: string; date: string; value: string } }) {
  const fmt = (c: number) => (c / 100).toLocaleString(locale, { style: "currency", currency: "USD", maximumFractionDigits: c >= 100_000 ? 0 : 2 });
  const fmtT = (t: string) => (t.length <= 10 ? new Date(`${t}T00:00:00Z`) : new Date(t)).toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const id = useId();
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, L = compact ? 6 : 64, R = 10, T = 10, B = compact ? 8 : 24;
  const geo = useMemo(() => {
    const ts = points.map((p) => Date.parse(p.t.length <= 10 ? `${p.t}T00:00:00Z` : p.t));
    const vs = points.map((p) => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (lo === hi) { lo = Math.max(0, lo * 0.9); hi = hi * 1.1 || 100; }
    const pad = (hi - lo) * 0.08;
    lo = Math.max(0, lo - pad); hi += pad;
    const t0 = Math.min(...ts), t1 = Math.max(...ts);
    const x = (t: number) => L + (t1 === t0 ? (W - L - R) / 2 : ((t - t0) / (t1 - t0)) * (W - L - R));
    const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    return { xs: ts.map(x), ys: vs.map(y), lo, hi, y };
  }, [points, H, L, B]);
  if (points.length === 0) return null;
  if (points.length < 2) return <p className="text-sm text-mute">One value recorded so far ({fmt(points[0].v)} on {fmtT(points[0].t)}). A chart appears after the next one.</p>;
  const d = geo.xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${geo.ys[i].toFixed(1)}`).join("");
  const onMove = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    geo.xs.forEach((x, i) => { if (Math.abs(x - px) < Math.abs(geo.xs[best] - px)) best = i; });
    setHover(best);
  };
  const h = hover !== null ? points[hover] : null;
  const ticks = [geo.hi, (geo.hi + geo.lo) / 2, geo.lo];
  return (
    <figure className="min-w-0">
      <div className="relative">
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-none select-none" role="img" aria-labelledby={`${id}-t`}
          tabIndex={0} onPointerMove={(e) => onMove(e.clientX)} onPointerLeave={() => setHover(null)}
          onKeyDown={(e) => { if (e.key === "ArrowRight") setHover((v) => Math.min(points.length - 1, (v ?? -1) + 1)); if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? points.length) - 1)); }}>
          <title id={`${id}-t`}>{locale !== "en" ? label : `${label}: ${points.length} points from ${fmtT(points[0].t)} (${fmt(points[0].v)}) to ${fmtT(points[points.length - 1].t)} (${fmt(points[points.length - 1].v)})`}</title>
          {!compact && ticks.map((v, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={geo.y(v)} y2={geo.y(v)} stroke="rgba(230,237,247,.08)" strokeWidth={1} />
              <text x={L - 8} y={geo.y(v) + 4} textAnchor="end" fontSize={11} fill="#9fb0cc">{fmt(Math.round(v))}</text>
            </g>
          ))}
          <path d={d} fill="none" stroke="#428DFF" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {points.length <= 60 && geo.xs.map((x, i) => <circle key={i} cx={x} cy={geo.ys[i]} r={3} fill="#428DFF" stroke="#142238" strokeWidth={2} />)}
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={geo.xs[hover]} x2={geo.xs[hover]} y1={T} y2={H - B} stroke="rgba(230,237,247,.35)" strokeWidth={1} />
              <circle cx={geo.xs[hover]} cy={geo.ys[hover]} r={5} fill="#428DFF" stroke="#E6EDF7" strokeWidth={2} />
            </g>
          )}
          {!compact && <>
            <text x={L} y={H - 6} fontSize={11} fill="#9fb0cc">{fmtT(points[0].t)}</text>
            <text x={W - R} y={H - 6} fontSize={11} fill="#9fb0cc" textAnchor="end">{fmtT(points[points.length - 1].t)}</text>
          </>}
        </svg>
        {h && (
          <div role="status" className="pointer-events-none absolute top-1 rounded-md border border-line-2 bg-[#0B111B] px-2 py-1 text-xs text-silver shadow" style={{ left: `${Math.min(70, Math.max(0, (geo.xs[hover!] / W) * 100 - 10))}%` }}>
            <span className="mono font-semibold">{fmt(h.v)}</span> <span className="text-mute">· {fmtT(h.t)}{h.note ? ` · ${h.note}` : ""}</span>
          </div>
        )}
      </div>
      <details className="mt-1 text-xs text-mute">
        <summary className="cursor-pointer">{labels?.table ?? "Show as table"}</summary>
        <div className="table-wrap relative mt-2 max-h-60 overflow-y-auto">
          <table className="table">
            <caption className="sr-only">{label}</caption>
            <thead><tr><th scope="col">{labels?.date ?? "Date"}</th><th scope="col" className="text-right">{labels?.value ?? "Value"}</th>{points.some((p) => p.note) && <th scope="col">Note</th>}</tr></thead>
            <tbody>{[...points].reverse().map((p, i) => <tr key={i}><td>{fmtT(p.t)}</td><td className="mono text-right">{fmt(p.v)}</td>{points.some((q) => q.note) && <td>{p.note ?? ""}</td>}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
