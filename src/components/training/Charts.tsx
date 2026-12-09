/**
 * Tiny dependency-free SVG charts for training progress. No hooks, so they render on the server
 * (dashboard) and in the browser (hub). One series each: one hue, no legend, a table view for screen readers.
 */
import { axisTicks } from "@/tools/practice/aim.logic";

const INK = "#8fa3bf";
const GRID = "rgba(143,163,191,.18)";
const MARK = "#428dff";

export function BarChart({ title, data, unit = "sessions" }: { title: string; data: { label: string; value: number }[]; unit?: string }) {
  const W = 560, H = 180, L = 34, B = 24, T = 10;
  const ticks = axisTicks(0, Math.max(1, ...data.map((d) => d.value)), 4);
  const top = ticks[ticks.length - 1] || 1;
  const slot = (W - L) / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(36, slot - 6));
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold text-silver">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}. Total ${total} ${unit}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={L - 6} y={y(t) + 4} fill={INK} fontSize="11" textAnchor="end">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = L + i * slot + (slot - bw) / 2;
          const h = Math.max(0, y(0) - y(d.value));
          return (
            <g key={d.label + i}>
              <rect x={L + i * slot} y={T} width={slot} height={H - T - B} fill="transparent"><title>{`${d.label}: ${d.value} ${unit}`}</title></rect>
              {h > 0 && <path d={`M${x},${y(0)} v${-(h - Math.min(4, h))} q0,-${Math.min(4, h)} ${Math.min(4, bw / 2)},-${Math.min(4, h)} h${bw - 2 * Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)} v${h - Math.min(4, h)} z`} fill={MARK} pointerEvents="none" />}
              <text x={L + i * slot + slot / 2} y={H - 6} fill={INK} fontSize="11" textAnchor="middle">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <details className="mt-1 text-xs text-dim">
        <summary className="cursor-pointer">Show as table</summary>
        <table className="table mt-1"><thead><tr><th scope="col">Period</th><th scope="col">{unit}</th></tr></thead>
          <tbody>{data.map((d, i) => <tr key={d.label + i}><td>{d.label}</td><td className="mono">{d.value}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function LineChart({ title, data, format, lowerIsBetter = false }: { title: string; data: { at: string; score: number }[]; format: (v: number) => string; lowerIsBetter?: boolean }) {
  if (data.length === 0) return <p className="text-sm text-mute">{title}: no results yet.</p>;
  const W = 560, H = 180, L = 46, B = 24, T = 10, R = 10;
  const vals = data.map((d) => d.score);
  const ticks = axisTicks(Math.min(...vals), Math.max(...vals), 4);
  const lo = ticks[0], hi = ticks[ticks.length - 1] === lo ? lo + 1 : ticks[ticks.length - 1];
  const x = (i: number) => (data.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (data.length - 1));
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const best = lowerIsBetter ? Math.min(...vals) : Math.max(...vals);
  const bi = vals.indexOf(best);
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold text-silver">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label={`${title}: ${data.length} results from ${data[0].at} to ${data[data.length - 1].at}. Latest ${format(vals[vals.length - 1])}, best ${format(best)}.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={L - 6} y={y(t) + 4} fill={INK} fontSize="11" textAnchor="end">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
          </g>
        ))}
        <polyline points={data.map((d, i) => `${x(i)},${y(d.score)}`).join(" ")} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" />
        {data.map((d, i) => (
          <circle key={i} cx={x(i)} cy={y(d.score)} r={i === bi ? 5 : 4} fill={MARK} stroke="#0a121f" strokeWidth={2}><title>{`${d.at}: ${format(d.score)}`}</title></circle>
        ))}
        <text x={x(bi)} y={Math.max(12, y(best) - 9)} fill="#e6edf7" fontSize="11" textAnchor="middle">best {format(best)}</text>
        <text x={L} y={H - 6} fill={INK} fontSize="11">{data[0].at}</text>
        <text x={W - R} y={H - 6} fill={INK} fontSize="11" textAnchor="end">{data[data.length - 1].at}</text>
      </svg>
      <details className="mt-1 text-xs text-dim">
        <summary className="cursor-pointer">Show as table</summary>
        <table className="table mt-1"><thead><tr><th scope="col">Date (UTC)</th><th scope="col">Score</th></tr></thead>
          <tbody>{data.map((d, i) => <tr key={i}><td>{d.at}</td><td className="mono">{format(d.score)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

export function ProgressBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-silver">{label}</span><span className="mono text-mute">{value} / {max}</span></div>
      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#14223a]" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
        <div className="h-full rounded-full bg-blue" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
