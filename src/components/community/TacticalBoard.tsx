"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { VIEWBOX, type GameMap } from "@/content/maps/types";
import { api } from "./api";

type Marker = { n: number; x: number; y: number; side: "T" | "CT" | "UTIL" };
type Label = { x: number; y: number; text: string };
type Data = { markers: Marker[]; texts: Label[] };
type Sel = { kind: "m" | "t"; i: number } | null;

const COLORS = { T: "#f5b942", CT: "#428DFF", UTIL: "#a3b3cc" } as const;
const SIDE_NAME = { T: "Terrorist", CT: "Counter-Terrorist", UTIL: "Utility" } as const;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Simple per-map tactical board: numbered markers and short text labels placed on our own schematic of the map
 * (not an in-game radar image). Fully keyboard operable: Tab to an item, arrow keys move it (Shift = bigger steps),
 * Delete removes it. Saved as JSON on the team.
 */
export function TacticalBoard({ teamId, boardId, map, initial, name }: { teamId: string; boardId: string; map: GameMap; initial: Data; name: string }) {
  const [data, setData] = useState<Data>(initial);
  const [side, setSide] = useState<Marker["side"]>("T");
  const [label, setLabel] = useState("");
  const [sel, setSel] = useState<Sel>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Sel>(null);

  useEffect(() => { setData(initial); setDirty(false); }, [initial]);

  const update = useCallback((fn: (d: Data) => Data) => { setData((d) => fn(d)); setDirty(true); setMsg(null); }, []);

  const nextNumber = (side: Marker["side"]) => {
    const used = new Set(data.markers.filter((m) => m.side === side).map((m) => m.n));
    let n = 1; while (used.has(n) && n < 99) n++;
    return n;
  };
  const addMarker = (x = VIEWBOX.w / 2, y = VIEWBOX.h / 2) => {
    if (data.markers.length >= 60) { setMsg("A board can hold up to 60 markers."); return; }
    const m: Marker = { n: nextNumber(side), x: Math.round(x), y: Math.round(y), side };
    update((d) => ({ ...d, markers: [...d.markers, m] }));
    setSel({ kind: "m", i: data.markers.length });
  };
  const addText = () => {
    const t = label.trim().slice(0, 60);
    if (!t) return;
    if (data.texts.length >= 30) { setMsg("A board can hold up to 30 labels."); return; }
    update((d) => ({ ...d, texts: [...d.texts, { x: VIEWBOX.w / 2, y: VIEWBOX.h / 2 - 40, text: t }] }));
    setSel({ kind: "t", i: data.texts.length });
    setLabel("");
  };
  const move = (s: NonNullable<Sel>, x: number, y: number) => update((d) => s.kind === "m"
    ? { ...d, markers: d.markers.map((m, i) => (i === s.i ? { ...m, x: clamp(Math.round(x), 0, VIEWBOX.w), y: clamp(Math.round(y), 0, VIEWBOX.h) } : m)) }
    : { ...d, texts: d.texts.map((t, i) => (i === s.i ? { ...t, x: clamp(Math.round(x), 0, VIEWBOX.w), y: clamp(Math.round(y), 0, VIEWBOX.h) } : t)) });
  const remove = (s: NonNullable<Sel>) => { update((d) => (s.kind === "m" ? { ...d, markers: d.markers.filter((_, i) => i !== s.i) } : { ...d, texts: d.texts.filter((_, i) => i !== s.i) })); setSel(null); };

  const toBoard = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * VIEWBOX.w, y: ((e.clientY - r.top) / r.height) * VIEWBOX.h };
  };
  const onKey = (s: NonNullable<Sel>, e: KeyboardEvent) => {
    const step = e.shiftKey ? 25 : 5;
    const item = s.kind === "m" ? data.markers[s.i] : data.texts[s.i];
    if (!item) return;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) { e.preventDefault(); move(s, item.x + d[0], item.y + d[1]); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(s); }
  };

  async function save() {
    setBusy(true); setMsg(null);
    try { await api(`/api/teams/${teamId}/boards/${boardId}`, { method: "PATCH", body: JSON.stringify({ data }) }); setDirty(false); setMsg("Board saved."); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }

  const where = (x: number, y: number) => {
    const c = map.callouts.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    return c ? `near ${c.name}` : `at ${Math.round(x)}, ${Math.round(y)}`;
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <fieldset className="flex items-center gap-1">
          <legend className="sr-only">Marker side</legend>
          {(["T", "CT", "UTIL"] as const).map((s) => (
            <label key={s} className={`btn btn-sm ${side === s ? "btn-primary" : "btn-ghost"}`}>
              <input type="radio" name={`side-${boardId}`} value={s} checked={side === s} onChange={() => setSide(s)} className="sr-only" />{s === "UTIL" ? "Utility" : s}
            </label>
          ))}
        </fieldset>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => addMarker()}>Add marker</button>
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); addText(); }}>
          <label className="sr-only" htmlFor={`lbl-${boardId}`}>Label text</label>
          <input id={`lbl-${boardId}`} className="input !min-h-9 !w-40 !py-1 text-sm" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label text" />
          <button type="submit" className="btn btn-ghost btn-sm" disabled={!label.trim()}>Add label</button>
        </form>
        <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={save} disabled={busy || !dirty}>{busy ? "Saving…" : dirty ? "Save board" : "Saved"}</button>
      </div>
      <p className="hint !mt-0">Click the map to drop a marker. Tab to a marker or label, then use the arrow keys to move it (hold Shift for bigger steps) and Delete to remove it. Schematic, not to scale.</p>
      <div className="relative mx-auto w-full max-w-[640px] overflow-hidden rounded-xl border border-line bg-[#0a121f]" style={{ aspectRatio: `${VIEWBOX.w} / ${VIEWBOX.h}` }}>
        <svg ref={svg} viewBox={`0 0 ${VIEWBOX.w} ${VIEWBOX.h}`} className="absolute inset-0 h-full w-full touch-none select-none" role="group" aria-label={`Tactical board "${name}" on a schematic of ${map.name}`}
          onPointerDown={(e) => { if (e.target === svg.current || (e.target as Element).getAttribute("data-bg")) { const p = toBoard(e); addMarker(p.x, p.y); } }}
          onPointerMove={(e) => { if (drag.current) { const p = toBoard(e); move(drag.current, p.x, p.y); } }}
          onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}>
          <rect width={VIEWBOX.w} height={VIEWBOX.h} fill="transparent" data-bg="1" />
          {map.callouts.map((c) => {
            const site = c.id === "a-site" || c.id === "b-site";
            return (
              <g key={c.id} aria-hidden="true" data-bg="1">
                <rect data-bg="1" x={c.x + 2} y={c.y + 2} width={c.w - 4} height={c.h - 4} rx="7" fill={site ? "rgba(66,141,255,.28)" : "#12233c"} stroke={site ? "#428DFF" : "#33507d"} strokeWidth="1.5" />
                <text data-bg="1" x={c.x + c.w / 2} y={c.y + c.h / 2 + 4} textAnchor="middle" fontSize="10" fill="#8496b3" style={{ pointerEvents: "none" }}>{c.name.length > 14 ? c.name.slice(0, 13) + "…" : c.name}</text>
              </g>
            );
          })}
          {data.texts.map((t, i) => {
            const s: NonNullable<Sel> = { kind: "t", i };
            const on = sel?.kind === "t" && sel.i === i;
            return (
              <g key={`t${i}`} tabIndex={0} role="button" aria-label={`Label "${t.text}" ${where(t.x, t.y)}. Arrow keys move, Delete removes.`} className="cursor-move outline-none"
                onFocus={() => setSel(s)} onKeyDown={(e) => onKey(s, e)} onPointerDown={(e) => { e.stopPropagation(); setSel(s); drag.current = s; (e.target as Element).setPointerCapture?.(e.pointerId); }}>
                <text x={t.x} y={t.y} textAnchor="middle" fontSize="16" fontWeight="700" fill="#E6EDF7" stroke="#0B111B" strokeWidth="4" paintOrder="stroke">{t.text}</text>
                {on && <rect x={t.x - t.text.length * 4.8 - 6} y={t.y - 18} width={t.text.length * 9.6 + 12} height="26" rx="4" fill="none" stroke="#6ba6ff" strokeDasharray="4 3" />}
              </g>
            );
          })}
          {data.markers.map((m, i) => {
            const s: NonNullable<Sel> = { kind: "m", i };
            const on = sel?.kind === "m" && sel.i === i;
            return (
              <g key={`m${i}`} tabIndex={0} role="button" aria-label={`${SIDE_NAME[m.side]} marker ${m.n} ${where(m.x, m.y)}. Arrow keys move, Delete removes.`} className="cursor-move outline-none"
                onFocus={() => setSel(s)} onKeyDown={(e) => onKey(s, e)} onPointerDown={(e) => { e.stopPropagation(); setSel(s); drag.current = s; (e.target as Element).setPointerCapture?.(e.pointerId); }}>
                <circle cx={m.x} cy={m.y} r="15" fill={COLORS[m.side]} stroke={on ? "#ffffff" : "#0B111B"} strokeWidth={on ? 4 : 2} />
                <text x={m.x} y={m.y + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0B111B" style={{ pointerEvents: "none" }}>{m.side === "UTIL" ? `U${m.n}` : m.n}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div aria-live="polite" className="min-h-5 text-sm text-mute">{msg}</div>
      {sel && (
        <p className="text-sm text-mute">Selected: {sel.kind === "m" && data.markers[sel.i] ? `${SIDE_NAME[data.markers[sel.i].side]} marker ${data.markers[sel.i].n}` : sel.kind === "t" && data.texts[sel.i] ? `label "${data.texts[sel.i].text}"` : "—"}{" "}
          <button type="button" className="text-blue-2 underline" onClick={() => remove(sel)}>Remove</button></p>
      )}
    </div>
  );
}
