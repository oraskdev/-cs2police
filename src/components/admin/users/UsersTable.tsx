"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useAdminApi } from "@/components/admin/adminFetch";
import type { BulkAction, BulkPreview, UserRow } from "@/lib/admin/users";

const BULK: { key: BulkAction; label: string; danger?: boolean }[] = [
  { key: "suspend", label: "Suspend", danger: true },
  { key: "unsuspend", label: "Unsuspend" },
  { key: "restrict_reporting", label: "Restrict reporting", danger: true },
  { key: "revoke_sessions", label: "Revoke sessions" },
  { key: "notice", label: "Send notice" },
];
const BULK_LIMIT = 100;
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

type ApplyResult = { result: { affected: number; skipped: { id: string }[]; failed: { id: string; error: string }[] } };

export function UsersTable({ rows, canBulk, showSpend }: { rows: UserRow[]; canBulk: boolean; showSpend: boolean }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<BulkAction>("suspend");
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [reason, setReason] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const ids = useMemo(() => rows.map((r) => r.id).filter((id) => sel.has(id)), [rows, sel]);
  const allOn = rows.length > 0 && ids.length === rows.length;
  const toggle = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n); setPreview(null); };
  const toggleAll = () => { setSel(allOn ? new Set() : new Set(rows.map((r) => r.id))); setPreview(null); };

  async function runPreview() {
    setBusy(true); setMsg(null); setPreview(null);
    const r = await call<{ preview: BulkPreview }>("/api/admin/users/bulk", "POST", { action, ids, preview: true });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setPreview(r.data.preview);
  }
  async function apply() {
    if (!preview) return;
    setBusy(true); setMsg(null);
    const r = await call<ApplyResult>("/api/admin/users/bulk", "POST", { action, ids, reason, ...(action === "notice" ? { subject, body: text } : {}) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const { affected, skipped, failed } = r.data.result;
    setMsg({ ok: failed.length === 0, text: `${affected} affected, ${skipped.length} skipped${failed.length ? `, ${failed.length} failed (${failed[0].error})` : ""}.` });
    setPreview(null); setSel(new Set()); setReason(""); setSubject(""); setText("");
    router.refresh();
  }

  const noticeMissing = action === "notice" && (subject.trim().length < 3 || text.trim().length < 5);
  const label = BULK.find((b) => b.key === action)!;

  return (
    <div>
      {dialog}
      {canBulk && (
        <section aria-label="Bulk actions" className="panel mb-3 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[170px]">
              <label className="label !text-xs" htmlFor="bulk-action">Bulk action for selected users</label>
              <select id="bulk-action" className="select" value={action} onChange={(e) => { setAction(e.target.value as BulkAction); setPreview(null); }}>
                {BULK.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy || ids.length === 0 || ids.length > BULK_LIMIT} onClick={() => void runPreview()}>{busy && !preview ? "Checking…" : `Preview (${ids.length} selected)`}</button>
            <p className="hint !mt-0 basis-full sm:basis-auto">
              {ids.length === 0 ? "Tick rows in the table to enable. " : ids.length > BULK_LIMIT ? `Too many selected: the limit is ${BULK_LIMIT}. ` : ""}
              Nothing changes until you review the preview and confirm. Limit {BULK_LIMIT} users per action.
            </p>
          </div>
          {preview && (
            <form className="mt-3 rounded-xl border border-line-2 bg-ink-2 p-3" onSubmit={(e) => { e.preventDefault(); void apply(); }}>
              <h3 className="text-sm font-semibold text-silver">{label.label}: {preview.eligible.length} will be affected, {preview.skipped.length} skipped</h3>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase text-dim">Will be affected</p>
                  {preview.eligible.length === 0 ? <p className="mt-1 text-sm text-mute">Nobody. There is nothing to confirm.</p> : (
                    <ul className="mt-1 max-h-48 overflow-auto text-sm">
                      {preview.eligible.map((u) => <li key={u.id} className="break-words py-0.5"><span className="text-silver">{u.personaName}</span> <span className="mono text-xs text-dim">{u.steamId}</span></li>)}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-dim">Skipped</p>
                  {preview.skipped.length === 0 ? <p className="mt-1 text-sm text-mute">Nobody.</p> : (
                    <ul className="mt-1 max-h-48 overflow-auto text-sm">
                      {preview.skipped.map((u) => <li key={u.id} className="break-words py-0.5"><span className="text-silver">{u.personaName}</span> <span className="mono text-xs text-dim">{u.steamId ?? u.id}</span> <span className="text-warn">({u.why})</span></li>)}
                    </ul>
                  )}
                </div>
              </div>
              {preview.eligible.length > 0 && (
                <>
                  {action === "notice" && (
                    <div className="mt-3 grid gap-2">
                      <div><label className="label" htmlFor="bulk-subject">Notice subject</label><input id="bulk-subject" className="input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
                      <div><label className="label" htmlFor="bulk-body">Notice message (in-app only; bulk notices are never emailed)</label><textarea id="bulk-body" className="textarea" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></div>
                    </div>
                  )}
                  <div className="mt-3">
                    <label className="label" htmlFor="bulk-reason">Reason (recorded in the audit log for every affected user)</label>
                    <input id="bulk-reason" className="input" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you doing this?" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={`btn btn-sm ${label.danger ? "btn-danger" : "btn-primary"}`} disabled={busy || reason.trim().length < 5 || noticeMissing}>{busy ? "Working…" : `Confirm: ${label.label.toLowerCase()} ${preview.eligible.length} user${preview.eligible.length === 1 ? "" : "s"}`}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>Cancel</button>
                  </div>
                </>
              )}
              {preview.eligible.length === 0 && <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => setPreview(null)}>Close</button>}
            </form>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
        </section>
      )}
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Users matching the current filters</caption>
          <thead>
            <tr>
              {canBulk && <th scope="col"><input type="checkbox" aria-label="Select all users on this page" checked={allOn} onChange={toggleAll} /></th>}
              <th scope="col">User</th><th scope="col">SteamID</th><th scope="col">Role</th><th scope="col">State</th><th scope="col">Signed up</th><th scope="col">Last active</th><th scope="col">Cases</th>
              {showSpend && <th scope="col">Spend</th>}
              <th scope="col">Premium</th><th scope="col">Flags</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                {canBulk && <td><input type="checkbox" aria-label={`Select ${u.personaName}`} checked={sel.has(u.id)} onChange={() => toggle(u.id)} /></td>}
                <th scope="row" className="!normal-case !tracking-normal">
                  <Link href={`/admin/users/${u.id}`} className="flex min-h-10 min-w-[150px] items-center gap-2 text-sm font-semibold text-silver hover:text-blue-2">
                    {u.avatarUrl ? <img src={u.avatarUrl} alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded" /> : <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded border border-line-2 bg-ink" />}
                    <span className="break-words">{u.personaName}</span>
                  </Link>
                </th>
                <td className="mono text-xs">{u.steamId.startsWith("email:") ? "Email account" : u.steamId}</td>
                <td>{u.role === "USER" ? <span className="text-mute">User</span> : <span className="badge badge-blue">{u.role.replace("_", " ")}</span>}</td>
                <td><span className={`badge ${u.state === "ACTIVE" ? "badge-ok" : u.state === "SUSPENDED" ? "badge-danger" : ""}`}>{u.state}</span></td>
                <td className="mono whitespace-nowrap text-xs">{day(u.createdAt)}</td>
                <td className="mono whitespace-nowrap text-xs">{day(u.lastActiveAt)}</td>
                <td className="mono">{u.cases}</td>
                {showSpend && <td className="mono">{usd(u.spendCents)}</td>}
                <td>{u.premium ? <span className="badge badge-blue">Premium</span> : <span className="text-dim">No</span>}</td>
                <td>
                  <span className="flex flex-wrap gap-1">
                    {u.restrictReporting && <span className="badge badge-warn">No reporting</span>}
                    {u.restrictCheckout && <span className="badge badge-warn">No checkout</span>}
                    {u.riskFlags.map((f) => <span key={f} className="badge badge-danger">{f}</span>)}
                    {!u.restrictReporting && !u.restrictCheckout && u.riskFlags.length === 0 && <span className="text-dim">None</span>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
