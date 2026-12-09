"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Layout } from "@/lib/command-center";

type W = { id: string; title: string };

export function LayoutEditor({ initial, widgets, shortcuts }: { initial: Layout; widgets: W[]; shortcuts: { id: string; label: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [l, setL] = useState<Layout>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const title = (id: string) => widgets.find((w) => w.id === id)?.title ?? id;

  const move = (i: number, d: -1 | 1) => setL((x) => { const o = [...x.order]; const j = i + d; if (j < 0 || j >= o.length) return x; [o[i], o[j]] = [o[j], o[i]]; return { ...x, order: o }; });
  const toggle = <K extends "hidden" | "shortcuts">(k: K, id: string) => setL((x) => ({ ...x, [k]: (x[k] as string[]).includes(id) ? (x[k] as string[]).filter((v) => v !== id) : [...(x[k] as string[]), id] }));
  const num = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));

  async function save() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/me/dashboard", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(l) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j as { error?: string }).error ?? "Could not save.");
      setOpen(false); router.refresh();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (!open) return <div className="flex justify-end"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} aria-expanded="false">Customise</button></div>;
  return (
    <div className="panel grid gap-4 p-4" role="region" aria-label="Customise Command Center">
      <div>
        <h3 className="font-bold text-silver">Widgets</h3>
        <p className="text-sm text-mute">Reorder with the arrows; untick to hide.</p>
        <ol className="mt-2 grid gap-1">
          {l.order.map((id, i) => (
            <li key={id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" aria-label={`Show ${title(id)}`} checked={!l.hidden.includes(id as never)} onChange={() => toggle("hidden", id)} />
              <span className="flex-1">{title(id)}</span>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${title(id)} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${title(id)} down`} disabled={i === l.order.length - 1} onClick={() => move(i, 1)}>↓</button>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3 className="font-bold text-silver">Quick launch shortcuts</h3>
        <div className="mt-2 flex flex-wrap gap-3">{shortcuts.map((s) => <label key={s.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={(l.shortcuts as string[]).includes(s.id)} onChange={() => toggle("shortcuts", s.id)} />{s.label}</label>)}</div>
      </div>
      <div>
        <h3 className="font-bold text-silver">Ratings you enter yourself</h3>
        <div className="mt-2 flex flex-wrap gap-3">
          <label className="grid gap-1 text-sm text-mute">Premier rating<input className="input w-32" type="number" min={0} max={60000} value={l.premierRating ?? ""} onChange={(e) => setL({ ...l, premierRating: num(e.target.value) })} /></label>
          <label className="grid gap-1 text-sm text-mute">FACEIT Elo<input className="input w-32" type="number" min={100} max={6000} value={l.faceitElo ?? ""} onChange={(e) => setL({ ...l, faceitElo: num(e.target.value) })} /></label>
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      <div className="flex gap-2"><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Save layout</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setL(initial); setOpen(false); }}>Cancel</button></div>
    </div>
  );
}
