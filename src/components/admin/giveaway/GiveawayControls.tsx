"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAdminApi } from "../adminFetch";

export type GiveawaySettings = {
  id: string; title: string; prizeText: string; winnersCount: number; startsAt: string; endsAt: string;
  status: "DRAFT" | "LIVE" | "CLOSED" | "DRAWN"; bonusNameTag: string; bonusTickets: number; rulesExtra: string | null;
};

/** ISO → value for <input type="datetime-local">, in UTC. */
const toLocalInput = (iso: string) => iso.slice(0, 16);
const fromLocalInput = (v: string) => (v ? `${v}:00.000Z` : "");

/** Settings editor: sends only the fields that changed, with a reason. Every save is audited server-side. */
export function GiveawaySettingsForm({ g }: { g: GiveawaySettings }) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const drawn = g.status === "DRAWN";
  const [v, setV] = useState({ title: g.title, prizeText: g.prizeText, winnersCount: String(g.winnersCount), startsAt: toLocalInput(g.startsAt), endsAt: toLocalInput(g.endsAt), status: g.status, bonusNameTag: g.bonusNameTag, bonusTickets: String(g.bonusTickets), rulesExtra: g.rulesExtra ?? "" });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const patch: Record<string, unknown> = {};
    if (v.title.trim() !== g.title) patch.title = v.title;
    if (v.prizeText.trim() !== g.prizeText) patch.prizeText = v.prizeText;
    if (v.rulesExtra.trim() !== (g.rulesExtra ?? "")) { if (v.rulesExtra.trim()) patch.rulesExtra = v.rulesExtra; else patch.clearRulesExtra = true; }
    if (!drawn) {
      if (Number(v.winnersCount) !== g.winnersCount) patch.winnersCount = Number(v.winnersCount);
      if (v.startsAt !== toLocalInput(g.startsAt)) patch.startsAt = fromLocalInput(v.startsAt);
      if (v.endsAt !== toLocalInput(g.endsAt)) patch.endsAt = fromLocalInput(v.endsAt);
      if (v.status !== g.status) patch.status = v.status;
      if (v.bonusNameTag.trim() !== g.bonusNameTag) patch.bonusNameTag = v.bonusNameTag;
      if (Number(v.bonusTickets) !== g.bonusTickets) patch.bonusTickets = Number(v.bonusTickets);
    }
    if (Object.keys(patch).length === 0) return setMsg({ ok: false, text: "Nothing has changed." });
    setBusy(true); setMsg(null);
    const r = await call(`/api/admin/giveaways/${g.id}`, "PATCH", { ...patch, reason });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Saved. Public pages are being refreshed." }); setReason("");
    router.refresh();
  }

  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
      {dialog}
      <div className="md:col-span-2"><label className="label" htmlFor="gs-title">Title</label><input id="gs-title" className="input" value={v.title} onChange={set("title")} maxLength={120} required /></div>
      <div className="md:col-span-2"><label className="label" htmlFor="gs-prize">Prize text</label><textarea id="gs-prize" className="textarea" rows={3} value={v.prizeText} onChange={set("prizeText")} maxLength={600} required /></div>
      <div><label className="label" htmlFor="gs-winners">Winners</label><input id="gs-winners" className="input mono" type="number" min={1} max={1000} value={v.winnersCount} onChange={set("winnersCount")} disabled={drawn} required /></div>
      <div><label className="label" htmlFor="gs-status">Status</label>
        <select id="gs-status" className="select" value={v.status} onChange={set("status")} disabled={drawn}>
          <option value="DRAFT">DRAFT — hidden from the public site</option>
          <option value="LIVE">LIVE — accepts entries between the dates</option>
          <option value="CLOSED">CLOSED — no entries, ready to draw</option>
          {drawn && <option value="DRAWN">DRAWN — final</option>}
        </select>
      </div>
      <div><label className="label" htmlFor="gs-starts">Entries open (UTC)</label><input id="gs-starts" className="input mono" type="datetime-local" value={v.startsAt} onChange={set("startsAt")} disabled={drawn} required /></div>
      <div><label className="label" htmlFor="gs-ends">Entries close (UTC)</label><input id="gs-ends" className="input mono" type="datetime-local" value={v.endsAt} onChange={set("endsAt")} disabled={drawn} required /></div>
      <div><label className="label" htmlFor="gs-tag">Bonus name tag</label><input id="gs-tag" className="input mono" value={v.bonusNameTag} onChange={set("bonusNameTag")} minLength={3} maxLength={32} disabled={drawn} required /><p className="hint">Matched anywhere in the Steam display name, ignoring case.</p></div>
      <div><label className="label" htmlFor="gs-bonus">Bonus tickets</label><input id="gs-bonus" className="input mono" type="number" min={0} max={100} value={v.bonusTickets} onChange={set("bonusTickets")} disabled={drawn} required /><p className="hint">0 switches the bonus off. A change applies to entries that already hold the bonus.</p></div>
      <div className="md:col-span-2"><label className="label" htmlFor="gs-extra">Extra rules (optional, shown on the giveaway and rules pages)</label><textarea id="gs-extra" className="textarea" rows={3} value={v.rulesExtra} onChange={set("rulesExtra")} maxLength={2000} /></div>
      <div className="md:col-span-2"><label className="label" htmlFor="gs-reason">Reason (recorded in the audit log)</label><input id="gs-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Why are you changing this?" /></div>
      <div className="flex flex-wrap items-center gap-3 md:col-span-2">
        <button className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 5}>{busy ? "Saving…" : "Save settings"}</button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
        {drawn && <span className="text-xs text-dim">Winners are drawn: only the texts can still be corrected.</span>}
      </div>
    </form>
  );
}

function ReasonPanel({ title, reason, setReason, busy, onConfirm, onCancel, confirmLabel }: { title: string; reason: string; setReason: (v: string) => void; busy: boolean; onConfirm: () => void; onCancel: () => void; confirmLabel: string }) {
  return (
    <form className="mt-2 w-full min-w-[260px] max-w-md rounded-xl border border-line-2 bg-ink-2 p-3 text-left" onSubmit={(e) => { e.preventDefault(); onConfirm(); }}>
      <p className="text-sm text-[#cdd8ea]">{title}</p>
      <label className="label mt-2">Reason (recorded in the audit log)
        <input className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Why do you need this?" />
      </label>
      <div className="mt-3 flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 5}>{busy ? "Working…" : confirmLabel}</button><button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

/** Explicit, audited reveal of one entrant's email and trade link. Nothing is fetched until staff confirm with a reason. */
export function RevealContact({ entryId }: { entryId: string }) {
  const { call, dialog } = useAdminApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [contact, setContact] = useState<{ email: string | null; tradeUrl: string | null; marketingOptIn: boolean } | null>(null);

  async function reveal() {
    setBusy(true); setErr(null);
    const r = await call<{ contact: NonNullable<typeof contact> }>(`/api/admin/giveaways/entries/${entryId}/reveal`, "POST", { reason });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setContact(r.data.contact); setOpen(false); setReason("");
  }

  if (contact) {
    return (
      <span className="block max-w-xs rounded-lg border border-line-2 bg-ink-2 p-2 text-xs">
        <span className="block text-dim">Email</span><span className="mono block break-all text-silver">{contact.email ?? "Erased (retention rule)"}</span>
        <span className="mt-1 block text-dim">Trade link</span>
        {contact.tradeUrl ? <a className="mono block break-all text-blue-2 hover:underline" href={contact.tradeUrl} target="_blank" rel="noopener noreferrer">{contact.tradeUrl}</a> : <span className="mono block text-silver">Erased (retention rule)</span>}
        <span className="mt-1 block text-dim">Marketing email: {contact.marketingOptIn ? "opted in" : "no"}</span>
        <button type="button" className="mt-1 text-blue-2 underline" onClick={() => setContact(null)}>Hide</button>
      </span>
    );
  }
  return (
    <span className="inline-block align-top">
      {dialog}
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((x) => !x)}>Reveal contact details</button>
      {open && <ReasonPanel title="Shows this entrant’s email address and trade link. The reveal is written to the audit log (the details themselves are not)." reason={reason} setReason={setReason} busy={busy} onConfirm={() => void reveal()} onCancel={() => setOpen(false)} confirmLabel="Reveal" />}
      {err && <span role="alert" className="mt-1 block text-xs text-danger">{err}</span>}
    </span>
  );
}

/** CSV export of the currently filtered entries, including contact details. Audited; needs a reason and a fresh 2FA check. */
export function ExportEntries({ giveawayId, filters }: { giveawayId: string; filters: Record<string, string | boolean | undefined> }) {
  const { call, dialog } = useAdminApi();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true); setMsg(null);
    const clean = Object.fromEntries(Object.entries(filters).filter(([, x]) => x !== undefined && x !== "" && x !== false));
    const r = await call<{ filename: string; rows: number; csv: string }>(`/api/admin/giveaways/${giveawayId}/export`, "POST", { ...clean, reason });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const url = URL.createObjectURL(new Blob([r.data.csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = r.data.filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMsg({ ok: true, text: `Exported ${r.data.rows} row${r.data.rows === 1 ? "" : "s"}.` }); setOpen(false); setReason("");
  }

  return (
    <span className="inline-block align-top">
      {dialog}
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((x) => !x)}>Export CSV</button>
      {open && <ReasonPanel title="Downloads the entries matching the current filters, including email addresses and trade links. Store the file securely and delete it when the prizes are delivered." reason={reason} setReason={setReason} busy={busy} onConfirm={() => void run()} onCancel={() => setOpen(false)} confirmLabel="Export" />}
      {msg && <span role={msg.ok ? "status" : "alert"} className={`mt-1 block text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
    </span>
  );
}
