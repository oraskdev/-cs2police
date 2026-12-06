"use client";
import { useRef, useState } from "react";

export type EvidenceRow = { round: number | null; time: string; category: string; description: string };
type Draft = { key: number; round: string; time: string; category: string; description: string };

const TIME_RE = /^(?:\d{1,8}|\d{1,3}:[0-5]\d)?$/;
let seq = 0;
const toDraft = (r: EvidenceRow): Draft => ({ key: ++seq, round: r.round === null ? "" : String(r.round), time: r.time, category: r.category, description: r.description });

/** Structured evidence entries for an Enhanced Report case. Saved encrypted through our own API. */
export function EvidenceOrganizer({ caseId, initial, categories, max, expiresAt }: { caseId: string; initial: EvidenceRow[]; categories: Record<string, string>; max: number; expiresAt: string | null }) {
  const [rows, setRows] = useState<Draft[]>(() => initial.map(toDraft));
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [expires, setExpires] = useState(expiresAt);
  const list = useRef<HTMLOListElement>(null);
  const firstCat = Object.keys(categories)[0];

  const edit = (key: number, patch: Partial<Draft>) => { setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r))); setDirty(true); setMsg(null); };
  function add() {
    if (rows.length >= max) return;
    const d: Draft = { key: ++seq, round: "", time: "", category: firstCat, description: "" };
    setRows((rs) => [...rs, d]); setDirty(true); setMsg(null);
    requestAnimationFrame(() => document.getElementById(`ev-${d.key}-round`)?.focus());
  }
  function remove(key: number) {
    setRows((rs) => rs.filter((r) => r.key !== key)); setDirty(true); setMsg(null);
    setErrors({});
  }
  function move(i: number, dir: -1 | 1) {
    setRows((rs) => { const j = i + dir; if (j < 0 || j >= rs.length) return rs; const c = [...rs]; [c[i], c[j]] = [c[j], c[i]]; return c; });
    setDirty(true); setMsg(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const items: EvidenceRow[] = rows.map((r) => {
      const round = r.round.trim() === "" ? null : Number(r.round);
      if (round !== null && (!Number.isInteger(round) || round < 1 || round > 99)) errs[`ev-${r.key}-round`] = "Round must be a whole number from 1 to 99.";
      if (!TIME_RE.test(r.time.trim())) errs[`ev-${r.key}-time`] = "Use a demo tick (digits only) or a time like 1:45.";
      if (!r.description.trim()) errs[`ev-${r.key}-desc`] = "Describe what to look at.";
      return { round, time: r.time.trim(), category: r.category, description: r.description.trim() };
    });
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) { setMsg({ ok: false, text: "Some entries need attention before saving." }); document.getElementById(first)?.focus(); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(`/api/cases/${caseId}/evidence`, { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; evidenceExpiresAt?: string | null };
      if (!r.ok) throw new Error(j.error ?? "Could not save your evidence entries.");
      setExpires(j.evidenceExpiresAt ?? null); setDirty(false);
      setMsg({ ok: true, text: `Saved ${items.length} ${items.length === 1 ? "entry" : "entries"}.` });
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof Error ? e2.message : "Could not save your evidence entries." });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} noValidate>
      {rows.length === 0 && <p className="rounded-xl border border-dashed border-line-2 p-4 text-sm text-mute">No entries yet. Add the rounds and moments worth reviewing so your notes are easy to follow when you write your report.</p>}
      <ol ref={list} className="grid gap-3">
        {rows.map((r, i) => {
          const id = `ev-${r.key}`;
          return (
            <li key={r.key} className="rounded-xl border border-line p-3">
              <fieldset>
                <legend className="mono text-xs font-semibold uppercase tracking-wider text-dim">Entry {i + 1}</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-[6rem_9rem_minmax(0,1fr)]">
                  <div>
                    <label className="label" htmlFor={`${id}-round`}>Round</label>
                    <input id={`${id}-round`} className="input mono" inputMode="numeric" maxLength={2} value={r.round} aria-invalid={!!errors[`${id}-round`]} aria-describedby={errors[`${id}-round`] ? `${id}-round-e` : undefined} onChange={(e) => edit(r.key, { round: e.target.value.replace(/[^\d]/g, "") })} />
                  </div>
                  <div>
                    <label className="label" htmlFor={`${id}-time`}>Tick or mm:ss</label>
                    <input id={`${id}-time`} className="input mono" inputMode="text" maxLength={8} placeholder="e.g. 1:45" value={r.time} aria-invalid={!!errors[`${id}-time`]} aria-describedby={errors[`${id}-time`] ? `${id}-time-e` : undefined} onChange={(e) => edit(r.key, { time: e.target.value.replace(/[^\d:]/g, "") })} />
                  </div>
                  <div className="min-w-0">
                    <label className="label" htmlFor={`${id}-cat`}>Category</label>
                    <select id={`${id}-cat`} className="select" value={r.category} onChange={(e) => edit(r.key, { category: e.target.value })}>
                      {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </div>
                </div>
                <div className="mt-3">
                  <label className="label" htmlFor={`${id}-desc`}>What to look at</label>
                  <textarea id={`${id}-desc`} className="textarea" rows={2} maxLength={300} value={r.description} aria-invalid={!!errors[`${id}-desc`]} aria-describedby={`${id}-desc-c${errors[`${id}-desc`] ? ` ${id}-desc-e` : ""}`} onChange={(e) => edit(r.key, { description: e.target.value })} />
                  <p id={`${id}-desc-c`} className="hint">{r.description.length}/300 — describe what happened, not who the person is.</p>
                </div>
                {(["round", "time", "desc"] as const).map((f) => errors[`${id}-${f}`] ? <p key={f} id={`${id}-${f}-e`} role="alert" className="mt-1 text-sm text-danger">{errors[`${id}-${f}`]}</p> : null)}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move entry ${i + 1} up`}>↑ Up</button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move entry ${i + 1} down`}>↓ Down</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(r.key)} aria-label={`Remove entry ${i + 1}`}>Remove</button>
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-ghost" onClick={add} disabled={rows.length >= max}>Add entry</button>
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{busy ? "Saving…" : "Save entries"}</button>
        <span className="text-sm text-dim">{rows.length}/{max} entries{dirty ? " · unsaved changes" : ""}</span>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm">{msg && (msg.ok ? <span className="text-ok">{msg.text}</span> : <span role="alert" className="text-danger">{msg.text}</span>)}</p>
      <p className="hint">Entries are stored encrypted and visible only to you.{expires ? ` They are removed automatically on ${new Date(expires).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })}.` : " A removal date is set when you save your first entry."}</p>
    </form>
  );
}
