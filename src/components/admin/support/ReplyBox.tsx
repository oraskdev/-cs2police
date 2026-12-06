"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "@/components/admin/adminFetch";

type Template = { key: string; label: string; body: string };
type ReplyOut = { result: { emailStatus: "SENT" | "SKIPPED" | "FAILED"; emailDetail?: string } };

/** Reply form with fixed templates. Shows the real email delivery outcome returned by the server. */
export function ReplyBox({ ticketId, templates, hasEmail, closed }: { ticketId: string; templates: Template[]; hasEmail: boolean; closed: boolean }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [text, setText] = useState("");
  const [tpl, setTpl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function insert() {
    const t = templates.find((x) => x.key === tpl);
    if (!t) return;
    setText((cur) => (cur.trim() ? `${cur.trimEnd()}\n\n${t.body}` : t.body));
  }
  async function send() {
    setBusy(true); setMsg(null);
    const r = await call<ReplyOut>(`/api/admin/support/${ticketId}/reply`, "POST", { body: text });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const { emailStatus, emailDetail } = r.data.result;
    setMsg({
      ok: emailStatus !== "FAILED",
      text: emailStatus === "SENT" ? "Reply saved and emailed." : emailStatus === "FAILED" ? `Reply saved, but the email failed (${emailDetail ?? "unknown error"}).` : `Reply saved. Email not sent (${emailDetail ?? "skipped"}).`,
    });
    setText(""); setTpl("");
    router.refresh();
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {dialog}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor="reply-tpl">Reply template</label>
          <select id="reply-tpl" className="select" value={tpl} onChange={(e) => setTpl(e.target.value)}>
            <option value="">Choose a template…</option>
            {templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!tpl} onClick={insert}>Insert</button>
      </div>
      <label className="label mt-3" htmlFor="reply-body">Reply</label>
      <textarea id="reply-body" className="textarea" rows={7} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="hint">
        {hasEmail ? "The reply is stored on the ticket and an email is attempted; the real delivery status is recorded on the message." : "This ticket has no email address: the reply is stored on the ticket and is visible to the user when signed in. No email will be sent."}
        {closed ? " The ticket is closed and stays closed unless you reopen it." : " Sending sets the ticket to PENDING."}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy || text.trim().length < 5}>{busy ? "Sending…" : "Send reply"}</button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

/** Assign the ticket to any staff member who can reply to support. */
export function AssignSelect({ ticketId, staff, current }: { ticketId: string; staff: { id: string; label: string }[]; current: string | null }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [val, setVal] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const r = await call(`/api/admin/support/${ticketId}`, "PATCH", { assigneeId: val || null });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: val ? "Assigned." : "Unassigned." });
    router.refresh();
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {dialog}
      <label className="label" htmlFor="assign-to">Assignee</label>
      <div className="flex flex-wrap gap-2">
        <select id="assign-to" className="select min-w-0 flex-1" value={val} onChange={(e) => setVal(e.target.value)}>
          <option value="">Unassigned</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button className="btn btn-ghost btn-sm" disabled={busy || val === (current ?? "")}>{busy ? "Saving…" : "Save"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-1 text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
    </form>
  );
}
