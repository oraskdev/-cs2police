"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { track } from "@/components/client-ui";
import { HISTORY_KEY, MODES, SIZES, axisTicks, mergeHistory, movingAverage, parseHistory, personalBests, serializeHistory, type AimMode, type AimSession } from "./aim.logic";

const RAW = "#93a4c0";
const AVG = "#6ba6ff";
const SURFACE = "#0c1524";

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Single-measure chart: each session as a dot plus the 7-session moving average as a line. One y-axis. */
function ProgressChart({ title, unit, values, dates, decimals = 0, note }: { title: string; unit: string; values: (number | null)[]; dates: string[]; decimals?: number; note: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const avg = useMemo(() => movingAverage(values, 7), [values]);
  const present = values.filter((v): v is number => v !== null);
  const H = 220;
  const M = { l: 46, r: 16, t: 14, b: 28 };
  const W = Math.max(width, 260);
  const ticks = present.length ? axisTicks(Math.min(...present), Math.max(...present)) : [0, 1];
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const n = values.length;
  const x = (i: number) => (n <= 1 ? M.l + (W - M.l - M.r) / 2 : M.l + (i / (n - 1)) * (W - M.l - M.r));
  const y = (v: number) => M.t + (1 - (v - lo) / (hi - lo || 1)) * (H - M.t - M.b);
  const path = avg.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" L");
  const fmt = (v: number) => `${v.toFixed(decimals)}${unit}`;
  const xLabels = n <= 1 ? [0] : Array.from(new Set([0, Math.floor((n - 1) / 2), n - 1]));
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!n) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = n <= 1 ? 0 : Math.round(((px - M.l) / (W - M.l - M.r)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const hv = hover !== null ? values[hover] : null;
  const ha = hover !== null ? avg[hover] : null;
  return (
    <div className="min-w-0 rounded-xl border border-line bg-[#0c1524] p-3 sm:p-4">
      <h3 className="display text-base font-semibold text-silver">{title}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
        <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill={RAW} /></svg>Each session</span>
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="10" aria-hidden="true"><line x1="0" y1="5" x2="18" y2="5" stroke={AVG} strokeWidth="2.5" /></svg>7-session moving average</span>
      </p>
      <div ref={ref} className="relative mt-2">
        <svg width={W} height={H} className="block max-w-full touch-pan-y" role="img" aria-label={`${title}: ${present.length} sessions plotted in order with a 7-session moving average. ${note} The same numbers are in the sessions table.`} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke="#1c2e4a" strokeWidth="1" />
              <text x={M.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8496b3" fontFamily="var(--font-mono)">{t}</text>
            </g>
          ))}
          {xLabels.map((i) => (
            <text key={i} x={x(i)} y={H - 8} textAnchor={n <= 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="#8496b3" fontFamily="var(--font-mono)">#{i + 1}</text>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={H - M.b} stroke="#46689e" strokeWidth="1" />}
          {path && <path d={`M${path}`} fill="none" stroke={AVG} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5.5 : 4} fill={RAW} stroke={SURFACE} strokeWidth="2" />))}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line-2 bg-[#142238] px-2.5 py-1.5 text-xs shadow-lg" style={x(hover) > W / 2 ? { right: W - x(hover) + 10 } : { left: x(hover) + 10 }}>
            <p className="mono text-dim">#{hover + 1} · {fmtDate(dates[hover])}</p>
            <p className="text-silver">Session: <span className="mono font-semibold">{hv === null ? "no hits" : fmt(hv)}</span></p>
            <p className="text-silver">7-session avg: <span className="mono font-semibold">{ha === null ? "–" : `${ha.toFixed(1)}${unit}`}</span></p>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-dim">{note} Horizontal axis: session number, oldest first.</p>
    </div>
  );
}

export default function AimAccuracyTracker() {
  return <div className="min-h-80 sm:min-h-[17rem]"><AimAccuracyTrackerContent /></div>;
}

function AimAccuracyTrackerContent() {
  const [sessions, setSessions] = useState<AimSession[] | null>(null);
  const [mode, setMode] = useState<AimMode | "all">("all");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const tracked = useRef(false);

  useEffect(() => {
    let list: AimSession[] = [];
    try { list = parseHistory(localStorage.getItem(HISTORY_KEY)); } catch {}
    setSessions(list);
    if (list.length && !tracked.current) { tracked.current = true; track("tool_complete", "aim-accuracy-tracker"); }
  }, []);

  const persist = (list: AimSession[]) => {
    setSessions(list);
    try { localStorage.setItem(HISTORY_KEY, serializeHistory(list)); } catch { setMsg({ tone: "err", text: "Browser storage is unavailable, so this change will be lost when you leave the page." }); }
  };

  const filtered = useMemo(() => (sessions ?? []).filter((s) => mode === "all" || s.mode === mode), [sessions, mode]);
  const bests = useMemo(() => personalBests(sessions ?? []), [sessions]);

  if (sessions === null) return <p className="text-sm text-mute">Loading your saved sessions…</p>;

  const exportJson = () => {
    const blob = new Blob([serializeHistory(sessions)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cs2police-aim-history-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg({ tone: "ok", text: `Exported ${sessions.length} sessions.` });
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) { setMsg({ tone: "err", text: "That file is too large to be an aim history export." }); return; }
    const incoming = parseHistory(await file.text());
    if (!incoming.length) { setMsg({ tone: "err", text: "No valid sessions were found in that file. Use a file exported from this page." }); return; }
    const merged = mergeHistory(sessions, incoming);
    const added = merged.length - sessions.length;
    persist(merged);
    setMsg({ tone: "ok", text: `Imported ${incoming.length} valid sessions (${Math.max(0, added)} new).` });
    if (fileRef.current) fileRef.current.value = "";
  };

  const tools = (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-ghost btn-sm" onClick={exportJson} disabled={!sessions.length}>Export JSON</button>
      <label className="btn btn-ghost btn-sm cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-blue-2">
        Import JSON
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void importJson(e.target.files?.[0])} />
      </label>
      {sessions.length > 0 && (confirmClear ? (
        <>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { persist([]); setConfirmClear(false); setMsg({ tone: "ok", text: "History cleared." }); }}>Yes, delete all sessions</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>Cancel</button>
        </>
      ) : (
        <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmClear(true)}>Clear history</button>
      ))}
    </div>
  );

  const status = msg && <p className={`mt-3 text-sm ${msg.tone === "err" ? "text-danger" : "text-ok"}`} role={msg.tone === "err" ? "alert" : "status"}>{msg.text}</p>;

  if (!sessions.length) {
    return (
      <div>
        <div className="rounded-xl border border-dashed border-line-2 p-6 text-center">
          <p className="display text-lg font-semibold">No sessions saved in this browser yet</p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-mute">This tracker only shows sessions you have actually played. It reads them from this browser’s storage, so there is nothing to chart until you finish a session in the aim trainer, or import a file you exported earlier.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/cs2-aim-trainer" className="btn btn-primary">Open the aim trainer</Link>
          </div>
        </div>
        <div className="mt-4">{tools}</div>
        {status}
      </div>
    );
  }

  const rows = filtered.slice().reverse();
  const shown = showAll ? rows : rows.slice(0, 15);
  const dates = filtered.map((s) => s.at);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:w-64">
          <label className="label" htmlFor="aat-mode">Show mode</label>
          <select id="aat-mode" className="select" value={mode} onChange={(e) => setMode(e.target.value as AimMode | "all")}>
            <option value="all">All modes ({sessions.length})</option>
            {(Object.keys(MODES) as AimMode[]).map((m) => <option key={m} value={m}>{MODES[m].label} ({sessions.filter((s) => s.mode === m).length})</option>)}
          </select>
        </div>
        {tools}
      </div>
      {status}

      <h2 className="display mt-6 text-lg font-semibold">Personal bests by mode</h2>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {bests.map((b) => (
          <div key={b.mode} className="rounded-xl border border-line bg-[#0c1524] p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-dim">{MODES[b.mode].label} · {b.sessions} {b.sessions === 1 ? "session" : "sessions"}</p>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-mute">Best score</dt><dd className="mono font-semibold text-silver">{b.bestScore.toLocaleString("en-US")}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-mute">Best accuracy</dt><dd className="mono font-semibold text-silver">{b.bestAccuracy}%</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-mute">Fastest avg. time to hit</dt><dd className="mono font-semibold text-silver">{b.fastestAvg !== null ? `${b.fastestAvg} ms` : "–"}</dd></div>
            </dl>
          </div>
        ))}
      </div>

      <h2 className="display mt-6 text-lg font-semibold">Progress over sessions</h2>
      {filtered.length === 0 ? (
        <p className="mt-2 text-sm text-mute">No sessions in this mode yet.</p>
      ) : (
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          <ProgressChart title="Accuracy (%)" unit="%" decimals={1} values={filtered.map((s) => s.accuracy)} dates={dates} note="Higher is better." />
          <ProgressChart title="Average time to hit (ms)" unit=" ms" values={filtered.map((s) => s.avgTimeToHit)} dates={dates} note="Lower is better. Sessions with no hits have no dot." />
        </div>
      )}
      {mode === "all" && new Set(sessions.map((s) => `${s.mode}/${s.size}/${s.input}`)).size > 1 && (
        <p className="mt-2 text-sm text-mute">These charts mix different modes, target sizes or input methods, which are not directly comparable. Pick one mode above for a fairer trend.</p>
      )}

      <h2 className="display mt-6 text-lg font-semibold">Sessions</h2>
      <div className="table-wrap mt-2">
        <table className="table">
          <caption className="sr-only">Saved aim trainer sessions, newest first</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Date</th><th scope="col">Mode</th><th scope="col">Setup</th><th scope="col">Hits</th><th scope="col">Misses</th><th scope="col">Accuracy</th><th scope="col">Avg. time</th><th scope="col">Score</th></tr></thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id}>
                <td className="mono text-dim">{filtered.indexOf(s) + 1}</td>
                <td className="mono whitespace-nowrap">{fmtDate(s.at)}</td>
                <td className="whitespace-nowrap">{MODES[s.mode].label}</td>
                <td className="whitespace-nowrap text-mute">{SIZES[s.size].label}, {s.duration}s, {s.input}</td>
                <td className="mono">{s.hits}</td>
                <td className="mono">{s.misses}</td>
                <td className="mono">{s.accuracy}%</td>
                <td className="mono whitespace-nowrap">{s.avgTimeToHit !== null ? `${s.avgTimeToHit} ms` : "–"}</td>
                <td className="mono font-semibold text-silver">{s.score.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 15 && <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => setShowAll((v) => !v)}>{showAll ? "Show fewer" : `Show all ${rows.length} sessions`}</button>}
      <p className="mt-4 text-sm text-mute">Everything here is stored only in this browser under the key <code className="mono text-silver">cs2p:aim-history</code>. Nothing is uploaded. <Link href="/cs2-aim-trainer" className="text-blue-2 underline underline-offset-2">Play another session</Link>.</p>
    </div>
  );
}
