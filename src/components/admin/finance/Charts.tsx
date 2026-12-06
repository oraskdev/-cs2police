import type { Breakdown, Funnel, RevenueDay } from "@/lib/admin/finance";
import { usd } from "../ui";

const pct = (r: number | null) => (r === null ? "n/a" : `${(r * 100).toFixed(1)}%`);

/**
 * Daily confirmed revenue vs pending value. Original SVG, no library.
 * The two series are separate bars (never stacked into one total) and differ by fill pattern as well as colour.
 * The same numbers are available in the table below the chart.
 */
export function RevenueChart({ days, tz }: { days: RevenueDay[]; tz: string }) {
  const max = Math.max(0, ...days.map((d) => Math.max(d.confirmedCents, d.pendingCents)));
  if (max === 0) return <p className="rounded-xl border border-dashed border-line-2 p-6 text-center text-sm text-mute">No confirmed or pending order value in this period, so there is nothing to chart.</p>;
  const W = 720, H = 220, L = 52, R = 8, T = 12, B = 26;
  const iw = W - L - R, ih = H - T - B;
  const slot = iw / days.length;
  const bw = Math.max(1, Math.min(14, slot / 2 - 1));
  const y = (c: number) => T + ih - (c / max) * ih;
  const ticks = [0, max / 2, max];
  const labelIdx = [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])];
  const confirmed = days.reduce((a, d) => a + d.confirmedCents, 0);
  const pending = days.reduce((a, d) => a + d.pendingCents, 0);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Bar chart by day (${tz}), ${days[0].day} to ${days[days.length - 1].day}. Confirmed revenue ${usd(confirmed)} in total; pending order value ${usd(pending)} in total. Highest single-day value ${usd(max)}.`}>
        <defs>
          <pattern id="fin-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#3a3012" /><rect width="2" height="5" fill="var(--color-warn)" /></pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-dim)">{usd(Math.round(t))}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = L + i * slot + slot / 2;
          return (
            <g key={d.day}>
              {d.confirmedCents > 0 && <rect x={x - bw} y={y(d.confirmedCents)} width={bw} height={T + ih - y(d.confirmedCents)} fill="var(--color-blue)"><title>{`${d.day}: confirmed ${usd(d.confirmedCents)} (${d.confirmedOrders} orders)`}</title></rect>}
              {d.pendingCents > 0 && <rect x={x} y={y(d.pendingCents)} width={bw} height={T + ih - y(d.pendingCents)} fill="url(#fin-hatch)"><title>{`${d.day}: pending ${usd(d.pendingCents)} (${d.pendingOrders} orders)`}</title></rect>}
            </g>
          );
        })}
        {labelIdx.map((i) => <text key={i} x={L + i * slot + slot / 2} y={H - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} fontSize="11" fill="var(--color-dim)">{days[i].day}</text>)}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-mute">
        <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill="var(--color-blue)" /></svg>Confirmed revenue (solid), by confirmation day</span>
        <span className="inline-flex items-center gap-1.5"><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill="url(#fin-hatch)" /></svg>Pending value (hatched), by order day: not revenue</span>
      </figcaption>
    </figure>
  );
}

export function BreakdownTable({ title, keyLabel, rows }: { title: string; keyLabel: string; rows: Breakdown[] }) {
  const max = Math.max(1, ...rows.map((r) => r.confirmedCents));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{title}</caption>
        <thead><tr><th scope="col">{keyLabel}</th><th scope="col">Confirmed</th><th scope="col">Orders</th><th scope="col" aria-hidden="true">Share</th><th scope="col">Pending</th><th scope="col">Pending orders</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className="!normal-case !text-sm !tracking-normal !text-silver">{r.key}</th>
              <td className="mono">{usd(r.confirmedCents)}</td>
              <td className="mono">{r.confirmedOrders}</td>
              <td aria-hidden="true" className="min-w-[90px]"><span className="block h-2 rounded bg-ink"><span className="block h-2 rounded bg-blue" style={{ width: `${(r.confirmedCents / max) * 100}%` }} /></span></td>
              <td className="mono text-mute">{usd(r.pendingCents)}</td>
              <td className="mono text-mute">{r.pendingOrders}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FunnelTable({ funnel }: { funnel: Funnel }) {
  const top = Math.max(1, ...funnel.steps.map((s) => s.count));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Conversion funnel</caption>
        <thead><tr><th scope="col">Step</th><th scope="col">Count</th><th scope="col">Rate from previous step</th><th scope="col" aria-hidden="true">Relative size</th></tr></thead>
        <tbody>
          {funnel.steps.map((s, i) => (
            <tr key={s.key}>
              <th scope="row" className="!normal-case !text-sm !tracking-normal !text-silver">{i + 1}. {s.label}</th>
              <td className="mono">{s.count.toLocaleString("en-US")}</td>
              <td className="mono">{i === 0 ? "—" : pct(s.rate)}</td>
              <td aria-hidden="true" className="min-w-[120px]"><span className="block h-2 rounded bg-ink"><span className="block h-2 rounded bg-blue" style={{ width: `${(s.count / top) * 100}%` }} /></span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
