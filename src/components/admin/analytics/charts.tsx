import Link from "next/link";
import type { ReactNode } from "react";
import type { FunnelRow } from "@/lib/admin/analytics";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(1)}%`);

/**
 * Daily line chart in plain SVG: current period (solid) vs. previous equal period (dashed, neutral).
 * One y-axis starting at zero; identity is carried by line style + legend, never colour alone;
 * every point has a native tooltip and the same numbers are available as a table below the chart.
 */
export function LineChart({ title, labels, current, previous, currentLabel = "Current period", previousLabel = "Previous period", prevLabels }: { title: string; labels: string[]; current: number[]; previous?: number[]; currentLabel?: string; previousLabel?: string; prevLabels?: string[] }) {
  const W = 640, H = 200, L = 44, R = 12, T = 12, B = 26;
  const count = labels.length;
  const max = Math.max(1, ...current, ...(previous ?? []));
  const top = niceMax(max);
  const x = (i: number) => (count <= 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (count - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const path = (s: number[]) => s.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const total = current.reduce((a, b) => a + b, 0);
  const prevTotal = previous?.reduce((a, b) => a + b, 0);
  const ticks = [0, top / 2, top];
  const xTicks = count <= 1 ? [0] : [...new Set([0, Math.floor((count - 1) / 2), count - 1])];
  const dense = count > 45;
  return (
    <figure className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title}: ${n(total)} in the current period${prevTotal !== undefined ? `, ${n(prevTotal)} in the previous period` : ""}. Daily values are in the table below.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#24385a" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8496b3">{compact(t)}</text>
          </g>
        ))}
        {xTicks.map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 && count > 1 ? "start" : i === count - 1 && count > 1 ? "end" : "middle"} fontSize="11" fill="#8496b3">{labels[i]?.slice(5)}</text>)}
        {previous && count > 1 && <path d={path(previous)} fill="none" stroke="#8496b3" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />}
        {count > 1 && <path d={path(current)} fill="none" stroke="#428dff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {previous?.map((v, i) => (
          <circle key={`p${i}`} cx={x(i)} cy={y(v)} r={dense ? 5 : 7} fill="transparent"><title>{`${prevLabels?.[i] ?? previousLabel}: ${n(v)} (previous)`}</title></circle>
        ))}
        {current.map((v, i) => (
          <g key={i}>
            {(!dense || count <= 1) && <circle cx={x(i)} cy={y(v)} r="3" fill="#428dff" stroke="#142238" strokeWidth="2" />}
            <circle cx={x(i)} cy={y(v)} r={dense ? 5 : 8} fill="transparent"><title>{`${labels[i]}: ${n(v)}`}</title></circle>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
        <span className="inline-flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><line x1="0" x2="22" y1="3" y2="3" stroke="#428dff" strokeWidth="2" /></svg>{currentLabel}: <span className="mono text-silver">{n(total)}</span></span>
        {previous && <span className="inline-flex items-center gap-1.5"><svg width="22" height="6" aria-hidden="true"><line x1="0" x2="22" y1="3" y2="3" stroke="#8496b3" strokeWidth="2" strokeDasharray="5 4" /></svg>{previousLabel}: <span className="mono text-silver">{n(prevTotal ?? 0)}</span></span>}
      </figcaption>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-blue-2">Show daily values as a table</summary>
        <div className="table-wrap mt-2 max-h-72 overflow-y-auto">
          <table className="table">
            <caption className="sr-only">{title} — daily values</caption>
            <thead><tr><th scope="col">Day</th><th scope="col" className="text-right">{currentLabel}</th>{previous && <th scope="col" className="text-right">{previousLabel}</th>}</tr></thead>
            <tbody>{labels.map((d, i) => <tr key={d}><td className="mono">{d}</td><td className="mono text-right">{n(current[i])}</td>{previous && <td className="mono text-right text-mute">{n(previous[i] ?? 0)}{prevLabels?.[i] ? <span className="text-dim"> ({prevLabels[i]})</span> : null}</td>}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : 10) * p;
}
function compact(v: number): string {
  return v >= 1_000_000 ? `${+(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(+v.toFixed(1));
}

export type BarRow = { label: string; value: number; href?: string; sub?: string };

/** Horizontal bar breakdown as a real table: label, SVG bar (one hue, zero-based) and the number itself. */
export function BarTable({ caption, rows, labelHead, valueHead, empty }: { caption: string; rows: BarRow[]; labelHead: string; valueHead: string; empty: ReactNode }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-line-2 p-4 text-center text-sm text-mute">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">{labelHead}</th><th scope="col" className="w-[34%]"><span className="sr-only">Relative size</span></th><th scope="col" className="text-right">{valueHead}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="max-w-[220px] break-words">{r.href ? <Link className="text-blue-2 underline-offset-2 hover:underline" href={r.href}>{r.label}</Link> : r.label}{r.sub && <span className="block text-xs text-dim">{r.sub}</span>}</td>
              <td aria-hidden="true"><svg width="100%" height="10" preserveAspectRatio="none" role="presentation"><rect x="0" y="1" width={`${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%`} height="8" rx="3" fill="#428dff" /></svg></td>
              <td className="mono text-right">{n(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FunnelTable({ caption, rows }: { caption: string; rows: FunnelRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Step</th><th scope="col" className="w-[26%]"><span className="sr-only">Relative size</span></th><th scope="col" className="text-right">Count</th><th scope="col" className="text-right">From previous step</th><th scope="col" className="text-right">Dropped</th><th scope="col" className="text-right">From first step</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.label}>
              <td><span className="mono text-dim">{i + 1}.</span> {r.label}{r.note && <span className="block text-xs text-dim">{r.note}</span>}</td>
              <td aria-hidden="true"><svg width="100%" height="10" preserveAspectRatio="none" role="presentation"><rect x="0" y="1" width={`${Math.max(r.count > 0 ? 1.5 : 0, (r.count / max) * 100)}%`} height="8" rx="3" fill="#428dff" /></svg></td>
              <td className="mono text-right">{n(r.count)}</td>
              <td className="mono text-right">{i === 0 ? "—" : pct(r.fromPrev)}</td>
              <td className="mono text-right">{r.dropPrev === null ? "—" : n(r.dropPrev)}</td>
              <td className="mono text-right">{i === 0 ? "—" : pct(r.fromFirst)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Small note used wherever a metric is a definition-dependent approximation. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs text-dim">{children}</p>;
}
