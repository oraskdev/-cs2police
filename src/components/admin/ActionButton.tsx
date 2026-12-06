"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "./adminFetch";

type Props = {
  label: string;
  url: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  /** Extra JSON body fields. */
  payload?: Record<string, unknown>;
  /** Confirmation text; when set, a confirm panel is shown before sending. */
  confirm?: string;
  /** Require a reason (sent as `reason`). */
  reason?: boolean;
  tone?: "primary" | "ghost" | "danger";
  small?: boolean;
  disabled?: boolean;
  /** Reason shown as tooltip + visible text when disabled. */
  disabledReason?: string;
  /** Extra free-text/select fields collected in the confirm panel. */
  fields?: { name: string; label: string; type?: "text" | "textarea" | "select" | "number" | "password"; options?: string[]; required?: boolean; placeholder?: string }[];
  onDoneHref?: string;
  successText?: string;
};

/** One consistent control for every admin mutation: confirm → reason → (re-auth) → result → refresh. */
export function ActionButton(p: Props) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const needsPanel = !!p.confirm || p.reason || (p.fields?.length ?? 0) > 0;
  const cls = `btn ${p.tone === "danger" ? "btn-danger" : p.tone === "primary" ? "btn-primary" : "btn-ghost"} ${p.small ? "btn-sm" : ""}`;

  async function send() {
    setBusy(true); setMsg(null);
    const extra: Record<string, unknown> = {};
    for (const f of p.fields ?? []) extra[f.name] = f.type === "number" ? Number(vals[f.name]) : vals[f.name] ?? "";
    const r = await call(p.url, p.method ?? "POST", { ...(p.payload ?? {}), ...extra, ...(p.reason ? { reason } : {}) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: p.successText ?? "Done" });
    setOpen(false); setReason(""); setVals({});
    if (p.onDoneHref) router.push(p.onDoneHref); else router.refresh();
  }

  if (p.disabled) {
    return <span className="inline-flex flex-col gap-1"><button type="button" className={cls} disabled aria-disabled="true" title={p.disabledReason}>{p.label}</button>{p.disabledReason && <span className="text-xs text-dim">{p.disabledReason}</span>}</span>;
  }
  const missing = (p.reason && reason.trim().length < 5) || (p.fields ?? []).some((f) => f.required && !(vals[f.name] ?? "").trim());
  return (
    <span className="inline-block align-top">
      {dialog}
      <button type="button" className={cls} disabled={busy} aria-expanded={needsPanel ? open : undefined} onClick={() => (needsPanel ? setOpen((v) => !v) : void send())}>{busy ? "Working…" : p.label}</button>
      {open && (
        <form className="mt-2 w-full min-w-[260px] max-w-md rounded-xl border border-line-2 bg-ink-2 p-3 text-left" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {p.confirm && <p className="text-sm text-[#cdd8ea]">{p.confirm}</p>}
          {(p.fields ?? []).map((f) => (
            <div key={f.name} className="mt-2">
              <label className="label" htmlFor={`${p.url}-${f.name}`}>{f.label}</label>
              {f.type === "select" ? (
                <select id={`${p.url}-${f.name}`} className="select" value={vals[f.name] ?? ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })}><option value="">Select…</option>{f.options?.map((o) => <option key={o} value={o}>{o}</option>)}</select>
              ) : f.type === "textarea" ? (
                <textarea id={`${p.url}-${f.name}`} className="textarea" rows={3} placeholder={f.placeholder} value={vals[f.name] ?? ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              ) : (
                <input id={`${p.url}-${f.name}`} className="input" type={f.type === "number" ? "number" : f.type === "password" ? "password" : "text"} autoComplete="off" placeholder={f.placeholder} value={vals[f.name] ?? ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
              )}
            </div>
          ))}
          {p.reason && (
            <div className="mt-2">
              <label className="label" htmlFor={`${p.url}-reason`}>Reason (recorded in the audit log)</label>
              <input id={`${p.url}-reason`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Why are you doing this?" />
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button className={`btn btn-sm ${p.tone === "danger" ? "btn-danger" : "btn-primary"}`} disabled={busy || missing}>Confirm</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <span role={msg.ok ? "status" : "alert"} className={`mt-1 block text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}
