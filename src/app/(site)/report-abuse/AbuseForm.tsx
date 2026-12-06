"use client";
import { useEffect, useRef, useState } from "react";

const TYPES: [string, string, string][] = [
  ["harassment", "Harassment or targeting of a person", "Someone is using CS2Police to stalk, threaten, dox or pile on to a player."],
  ["case_misuse", "Misuse of cases or reporting", "False reports, coordinated or mass reporting, or attempts to get around limits."],
  ["content", "Problem with content on the site", "A page, guide or news item that is harmful, unlawful or names an individual."],
  ["impersonation", "Impersonation", "Someone is pretending to be CS2Police, Valve or an authority."],
  ["other", "Something else", "Any other misuse of the service."],
];
type Errors = Partial<Record<"message" | "email" | "form", string>>;

export function AbuseForm() {
  const [subjectType, setType] = useState("harassment");
  const [subjectRef, setRef] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const emRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (done) doneRef.current?.focus(); }, [done]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    const m = message.trim(), em = email.trim();
    if (m.length < 20) errs.message = "Please describe what happened in at least 20 characters.";
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) errs.email = "Enter a valid email address, or leave it empty.";
    setErrors(errs);
    if (errs.message) { msgRef.current?.focus(); return; }
    if (errs.email) { emRef.current?.focus(); return; }
    setBusy(true);
    try {
      const r = await fetch("/api/abuse", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subjectType, message: m, ...(subjectRef.trim() ? { subjectRef: subjectRef.trim() } : {}), ...(em ? { contactEmail: em } : {}) }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; reference?: string };
      if (!r.ok || !j.reference) throw new Error(j.error ?? "Your report could not be sent. Please try again.");
      setDone(j.reference); setMessage(""); setRef("");
    } catch (e2) {
      setErrors({ form: e2 instanceof Error ? e2.message : "Your report could not be sent. Please try again." });
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="panel border-[#1f6b3d] p-5 outline-none">
        <p className="display text-xl font-bold text-silver">Report received</p>
        <p className="mt-2 text-[#cdd8ea]">Your reference is <strong className="mono text-silver">{done}</strong>. Our safety staff will review it.</p>
        <p className="mt-2 text-sm text-mute">We may not be able to tell you what action was taken against another account, but every report is read. If you left an email address we will contact you only if we need more detail.</p>
        <button type="button" className="btn btn-ghost mt-4" onClick={() => setDone(null)}>Send another report</button>
      </div>
    );
  }
  const current = TYPES.find(([k]) => k === subjectType);
  return (
    <form onSubmit={submit} noValidate className="panel p-4 sm:p-5" aria-labelledby="af-h">
      <h2 id="af-h" className="text-xl font-bold">Report misuse of CS2Police</h2>
      <p className="mt-1 text-sm text-mute">You do not need an account, and you can report without leaving any contact details.</p>
      <div className="mt-4 grid gap-4">
        <div>
          <label className="label" htmlFor="af-type">What are you reporting?</label>
          <select id="af-type" className="select" value={subjectType} onChange={(e) => setType(e.target.value)} aria-describedby="af-type-h">
            {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <p id="af-type-h" className="hint">{current?.[2]}</p>
        </div>
        <div>
          <label className="label" htmlFor="af-ref">Reference (optional)</label>
          <input id="af-ref" className="input" maxLength={200} value={subjectRef} onChange={(e) => setRef(e.target.value)} aria-describedby="af-ref-h" autoComplete="off" />
          <p id="af-ref-h" className="hint">Anything that helps us find it: a page address on cs2police.com, a case ID, or the SteamID64 of the account being targeted.</p>
        </div>
        <div>
          <label className="label" htmlFor="af-msg">What happened?</label>
          <textarea ref={msgRef} id="af-msg" className="textarea" rows={7} maxLength={4000} required value={message} aria-invalid={!!errors.message} aria-describedby={`af-msg-h${errors.message ? " af-msg-e" : ""}`} onChange={(e) => { setMessage(e.target.value); setErrors((x) => ({ ...x, message: undefined })); }} />
          <p id="af-msg-h" className="hint">{message.length}/4000. Describe what you saw and where. Please do not include passwords or other people’s private information.</p>
          {errors.message && <p id="af-msg-e" role="alert" className="mt-1 text-sm text-danger">{errors.message}</p>}
        </div>
        <div>
          <label className="label" htmlFor="af-em">Contact email (optional)</label>
          <input ref={emRef} id="af-em" type="email" inputMode="email" autoComplete="email" className="input sm:max-w-md" maxLength={200} value={email} aria-invalid={!!errors.email} aria-describedby={`af-em-h${errors.email ? " af-em-e" : ""}`} onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })); }} />
          <p id="af-em-h" className="hint">Only used if we need to ask you for more detail about this report.</p>
          {errors.email && <p id="af-em-e" role="alert" className="mt-1 text-sm text-danger">{errors.email}</p>}
        </div>
      </div>
      {errors.form && <p role="alert" className="mt-4 text-sm text-danger">{errors.form}</p>}
      <button type="submit" className="btn btn-primary mt-5 w-full sm:w-auto" disabled={busy}>{busy ? "Sending…" : "Send report"}</button>
    </form>
  );
}
