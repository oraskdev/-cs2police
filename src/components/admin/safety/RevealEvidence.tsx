"use client";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";

type Revealed = { evidence: string | null; items: string | null; expiresAt: string | null };

function pretty(items: string): string {
  try { return JSON.stringify(JSON.parse(items), null, 2); } catch { return items; }
}

/**
 * Evidence is never part of the page. It is fetched only after an explicit action with a reason,
 * the server writes `case.evidence_view` to the audit log first, and the text lives only in this component's memory.
 */
export function RevealEvidence({ caseId, disabledReason }: { caseId: string; disabledReason?: string }) {
  const { call, dialog } = useAdminApi();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<Revealed | null>(null);

  if (disabledReason) {
    return <div><button type="button" className="btn btn-ghost" disabled aria-disabled="true" title={disabledReason}>Reveal evidence</button><p className="hint">{disabledReason}</p></div>;
  }
  if (data) {
    return (
      <div aria-live="polite">
        <p className="mb-2 text-xs text-warn">Revealed for this view only. This access was recorded in the audit log with your reason. Do not copy it outside the case.</p>
        {data.evidence !== null && (<><h3 className="label">Evidence notes written by the reporter</h3><pre className="mono max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-sm text-silver">{data.evidence}</pre></>)}
        {data.items !== null && (<><h3 className="label mt-3">Structured evidence items</h3><pre className="mono max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-xs text-silver">{pretty(data.items)}</pre></>)}
        <p className="hint">Unverified statements by the reporter. They are not findings about the reported account.</p>
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => { setData(null); setReason(""); }}>Hide evidence</button>
      </div>
    );
  }
  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(null);
      const r = await call<Revealed>(`/api/admin/cases/${caseId}/evidence`, "POST", { reason });
      setBusy(false);
      if (!r.ok) return setErr(r.error);
      setData(r.data);
    }}>
      {dialog}
      <label className="label" htmlFor="reveal-reason">Why do you need to read this evidence? (recorded in the audit log)</label>
      <input id="reveal-reason" className="input max-w-xl" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. reviewing abuse complaint about this case" />
      <p className="hint">The evidence stays encrypted and hidden until you confirm. Every reveal is logged with your account, time and reason.</p>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      <button className="btn btn-primary mt-3" disabled={busy || reason.trim().length < 5}>{busy ? "Decrypting…" : "Reveal evidence"}</button>
    </form>
  );
}
