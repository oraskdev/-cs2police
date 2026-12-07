"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";

export type SettingRow = {
  key: string; label: string; help: string; editor: "boolean" | "int" | "text" | "textarea" | "list" | "json";
  unit?: string; min?: number; max?: number; secretish: boolean; isSet?: boolean;
  value: unknown; default: unknown; overridden: boolean; updatedAt: string | null;
};

const show = (v: unknown) => (typeof v === "boolean" ? (v ? "On" : "Off") : Array.isArray(v) ? v.join(", ") || "(empty)" : v === "" ? "(empty)" : String(v));

/** One typed setting: edit → save (server validates, audits, asks for TOTP re-auth) → reset to default. */
export function SettingEditor({ s, canWrite }: { s: SettingRow; canWrite: boolean }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const initial = s.editor === "list" ? (s.value as string[]).join("\n") : s.editor === "boolean" ? (s.value ? "true" : "false") : s.secretish ? "" : String(s.value ?? "");
  const [val, setVal] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const id = `set-${s.key}`;
  const changed = val !== initial;
  const ro = !canWrite;

  function parsed(): unknown {
    if (s.editor === "boolean") return val === "true";
    if (s.editor === "int") return val.trim() === "" ? NaN : Number(val);
    if (s.editor === "list") return val.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
    return val;
  }
  async function send(method: "PUT" | "DELETE") {
    setBusy(true); setMsg(null);
    const v = parsed();
    if (method === "PUT" && typeof v === "number" && Number.isNaN(v)) { setBusy(false); return setMsg({ ok: false, text: "Enter a number." }); }
    const r = await call<{ changed: boolean }>(`/api/admin/settings/${encodeURIComponent(s.key)}`, method, method === "PUT" ? { value: v } : undefined);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: method === "DELETE" ? "Reset to default." : r.data.changed ? "Saved." : "No change." });
    router.refresh();
  }

  return (
    <div className={`grid gap-3 border-b border-line py-4 last:border-b-0 ${s.editor === "textarea" ? "" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]"}`}>
      {dialog}
      <div className="min-w-0">
        <label htmlFor={id} className="font-semibold">{s.label}</label>
        <p className="mono break-all text-xs text-dim">{s.key}</p>
        <p className="mt-1 text-sm text-mute">{s.help}</p>
        <p className="mt-1 text-xs text-dim">Default: <span className="mono">{show(s.default)}</span>{s.overridden ? <> · <span className="text-warn">overridden</span>{s.updatedAt ? ` on ${s.updatedAt.slice(0, 16).replace("T", " ")} UTC` : ""}</> : " · using default"}</p>
      </div>
      <form className="min-w-0" onSubmit={(e) => { e.preventDefault(); void send("PUT"); }}>
        {s.editor === "boolean" ? (
          <select id={id} className="select" value={val} disabled={ro || busy} onChange={(e) => { setVal(e.target.value); setMsg(null); }}><option value="true">On</option><option value="false">Off</option></select>
        ) : s.editor === "int" ? (
          <div className="flex items-center gap-2"><input id={id} className="input mono" type="number" inputMode="numeric" step={1} min={s.min} max={s.max} value={val} readOnly={ro} disabled={busy} aria-describedby={`${id}-h`} onChange={(e) => { setVal(e.target.value); setMsg(null); }} />{s.unit && <span className="shrink-0 text-xs text-dim">{s.unit}</span>}</div>
        ) : s.editor === "list" ? (
          <textarea id={id} className="textarea mono text-sm" rows={Math.min(8, Math.max(3, val.split("\n").length))} value={val} readOnly={ro} disabled={busy} spellCheck={false} onChange={(e) => { setVal(e.target.value); setMsg(null); }} />
        ) : s.editor === "textarea" ? (
          <textarea id={id} className="textarea min-h-48 w-full text-sm" rows={10} value={val} readOnly={ro} disabled={busy} onChange={(e) => { setVal(e.target.value); setMsg(null); }} />
        ) : (
          <input id={id} className="input" type="text" value={val} readOnly={ro} disabled={busy} autoComplete="off" spellCheck={false} placeholder={s.secretish ? (s.isSet ? `Set (${String(s.value)}) — enter a new URL to replace` : "Not set") : undefined} onChange={(e) => { setVal(e.target.value); setMsg(null); }} />
        )}
        {s.editor === "int" && <p id={`${id}-h`} className="hint">Allowed: {s.min?.toLocaleString("en-US")}–{s.max?.toLocaleString("en-US")}</p>}
        {s.secretish && <p className="hint">The stored value is never displayed in full. Use “Reset to default” to clear it.</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary btn-sm" disabled={ro || busy || !changed || (s.secretish && !val.trim())} title={ro ? "Only the OWNER can change settings" : undefined}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={ro || busy || !s.overridden} title={ro ? "Only the OWNER can change settings" : !s.overridden ? "Already using the default" : undefined} onClick={() => { if (window.confirm(`Reset “${s.label}” to its default (${show(s.default)})?`)) void send("DELETE"); }}>Reset to default</button>
          {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
        </div>
      </form>
    </div>
  );
}
