"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "@/components/admin/adminFetch";

type Out = { result: { email: "SENT" | "SKIPPED" | "FAILED"; emailDetail?: string } };

/** Transactional notice: always creates an in-app notification; shows the real email outcome returned by the server. */
export function NoticeForm({ userId, canEmail, emailBlockedReason }: { userId: string; canEmail: boolean; emailBlockedReason?: string }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [email, setEmail] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send() {
    setBusy(true); setMsg(null);
    const r = await call<Out>(`/api/admin/users/${userId}/notice`, "POST", { subject, body: text, email: email ? "yes" : "no", reason });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const { email: st, emailDetail } = r.data.result;
    setMsg({ ok: st !== "FAILED", text: `In-app notice created. Email: ${st}${emailDetail ? ` (${emailDetail})` : ""}.` });
    setOpen(false); setSubject(""); setText(""); setReason(""); setEmail(false);
    router.refresh();
  }
  const missing = subject.trim().length < 3 || text.trim().length < 5 || reason.trim().length < 5;
  return (
    <span className="inline-block align-top">
      {dialog}
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Send notice</button>
      {open && (
        <form className="mt-2 w-full min-w-[260px] max-w-md rounded-xl border border-line-2 bg-ink-2 p-3 text-left" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <p className="text-sm text-[#cdd8ea]">Sends a transactional notice. An in-app notification is always created.</p>
          <label className="label mt-2" htmlFor="notice-subject">Subject</label>
          <input id="notice-subject" className="input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
          <label className="label mt-2" htmlFor="notice-body">Message</label>
          <textarea id="notice-body" className="textarea" rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
          <label className="mt-2 flex min-h-11 items-center gap-2 text-sm text-mute" htmlFor="notice-email">
            <input id="notice-email" type="checkbox" checked={email} disabled={!canEmail} onChange={(e) => setEmail(e.target.checked)} />
            Also attempt an email copy
          </label>
          <p className="hint">{canEmail ? "Email is sent only if email delivery is configured and enabled; the outcome is shown after sending." : emailBlockedReason}</p>
          <label className="label mt-2" htmlFor="notice-reason">Reason (recorded in the audit log)</label>
          <input id="notice-reason" className="input" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you doing this?" />
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary btn-sm" disabled={busy || missing}>{busy ? "Sending…" : "Confirm"}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <span role={msg.ok ? "status" : "alert"} className={`mt-1 block text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}
