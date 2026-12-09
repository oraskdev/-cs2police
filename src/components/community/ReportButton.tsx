"use client";

import { useId, useState } from "react";
import { api } from "./api";

const REASONS: [string, string][] = [["spam", "Spam or advertising"], ["harassment", "Harassment or hate"], ["cheating_or_boosting", "Cheating, boosting or account selling"], ["scam", "Scam or phishing"], ["inappropriate", "Inappropriate content"], ["other", "Something else"]];

/** Sends a report to the CS2Police moderation queue. The reported person is not told who reported them. */
export function ReportButton({ kind, id, label = "Report", small = true }: { kind: "listing" | "contact" | "team" | "tournament"; id: string; label?: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("spam");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const uid = useId();
  if (!open) return <button type="button" className={`btn btn-ghost ${small ? "btn-sm" : ""}`} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form className="grid w-full max-w-md gap-2 rounded-lg border border-line bg-ink p-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setState({});
      try { const r = await api<{ reference: string }>("/api/community/report", { method: "POST", body: JSON.stringify({ kind, id, reason, message }) }); setState({ ok: `Thanks. Our moderators will review it (reference ${r.reference}).` }); }
      catch (err) { setState({ err: (err as Error).message }); } finally { setBusy(false); }
    }}>
      <label className="label" htmlFor={`${uid}-r`}>Why are you reporting this?</label>
      <select id={`${uid}-r`} className="select" value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <label className="label" htmlFor={`${uid}-m`}>Details (optional)</label>
      <textarea id={`${uid}-m`} className="textarea" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
      <div aria-live="polite" className="text-sm">{state.ok && <span className="text-[#bbf7d0]">{state.ok}</span>}{state.err && <span className="text-[#ffd4d4]">{state.err}</span>}</div>
      <div className="flex gap-2">{!state.ok && <button className="btn btn-primary btn-sm" disabled={busy}>Send report</button>}<button type="button" className="btn btn-ghost btn-sm" onClick={() => { setOpen(false); setState({}); }}>Close</button></div>
    </form>
  );
}
