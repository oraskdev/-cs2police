"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type ApiResult = { ok: boolean; status: number; data: Record<string, unknown> };

async function api(url: string, method: string, payload?: unknown): Promise<ApiResult> {
  try {
    const r = await fetch(url, { method, credentials: "same-origin", headers: payload === undefined ? undefined : { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error. Check your connection and try again." } };
  }
}
const errText = (r: ApiResult, fallback: string) => (typeof r.data.error === "string" ? r.data.error : fallback);

/**
 * A button that calls one of our own JSON endpoints, optionally after an inline confirmation,
 * then refreshes the server-rendered page (or navigates). Errors are announced with role="alert".
 */
export function ApiButton({ url, method = "POST", payload, label, busyLabel, confirm, confirmLabel = "Confirm", className = "btn btn-ghost btn-sm", then = "refresh", fail = "That did not work. Please try again.", describedBy }: { url: string; method?: "POST" | "PUT" | "PATCH" | "DELETE"; payload?: unknown; label: ReactNode; busyLabel?: string; confirm?: string; confirmLabel?: string; className?: string; then?: "refresh" | { href: string }; fail?: string; describedBy?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const confirmBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) confirmBtn.current?.focus(); }, [asking]);

  async function run() {
    setBusy(true); setErr(null);
    const r = await api(url, method, payload);
    setBusy(false); setAsking(false);
    if (!r.ok) return setErr(errText(r, fail));
    if (then === "refresh") router.refresh(); else window.location.assign(then.href);
  }
  return (
    <span className="inline-flex max-w-full flex-col items-start gap-1.5">
      {!asking ? (
        <button type="button" className={className} disabled={busy} aria-describedby={describedBy} onClick={() => (confirm ? setAsking(true) : void run())}>{busy ? busyLabel ?? "Working…" : label}</button>
      ) : (
        <span className="rounded-xl border border-line-2 p-3 text-left">
          <span className="block text-sm text-[#cdd8ea]">{confirm}</span>
          <span className="mt-2 flex flex-wrap gap-2">
            <button ref={confirmBtn} type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => void run()}>{busy ? busyLabel ?? "Working…" : confirmLabel}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
          </span>
        </span>
      )}
      {err && <span role="alert" className="text-sm text-danger">{err}</span>}
    </span>
  );
}

export function SignOutButton({ className = "btn btn-ghost" }: { className?: string }) {
  return <ApiButton url="/api/auth/logout" label="Sign out" busyLabel="Signing out…" className={className} then={{ href: "/" }} fail="Could not sign out. Please try again." />;
}

/* ───────────────────────── Notification preferences ───────────────────────── */

type Prefs = { email: boolean; banChanges: boolean; productNotices: boolean };
const PREF_ROWS: { key: keyof Prefs; title: string; text: string }[] = [
  { key: "email", title: "Email delivery", text: "Allow CS2Police to send the notifications you switch on below to your verified email address. Off means in-app only." },
  { key: "banChanges", title: "Public ban changes on watched accounts", text: "Tell me when the public Steam ban record of an account on my watchlist changes." },
  { key: "productNotices", title: "Service notices", text: "Important notices about features I use, such as a tool being retired or a change to these terms. Not marketing." },
];

export function PrefsForm({ initial, emailVerified }: { initial: Prefs; emailVerified: boolean }) {
  const [prefs, setPrefs] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = PREF_ROWS.some((r) => prefs[r.key] !== saved[r.key]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await api("/api/account/prefs", "PUT", prefs);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: errText(r, "Could not save your preferences.") });
    setSaved(prefs); setMsg({ ok: true, text: "Preferences saved." });
  }
  return (
    <form onSubmit={save} noValidate>
      <fieldset className="grid gap-3">
        <legend className="sr-only">Notification preferences</legend>
        {PREF_ROWS.map((r) => (
          <label key={r.key} htmlFor={`pref-${r.key}`} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:border-line-2">
            <input id={`pref-${r.key}`} type="checkbox" className="mt-0.5 shrink-0" checked={prefs[r.key]} onChange={(e) => { setPrefs({ ...prefs, [r.key]: e.target.checked }); setMsg(null); }} />
            <span className="min-w-0"><span className="block font-semibold text-silver">{r.title}</span><span className="block text-sm text-mute">{r.text}</span></span>
          </label>
        ))}
      </fieldset>
      {prefs.email && !emailVerified && <p className="hint">Email delivery only starts once you have a verified email address (below) and email sending is enabled on the service.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{busy ? "Saving…" : "Save preferences"}</button>
        <span aria-live="polite" className="text-sm">{msg && (msg.ok ? <span className="text-ok">{msg.text}</span> : <span role="alert" className="text-danger">{msg.text}</span>)}</span>
      </div>
    </form>
  );
}

/* ───────────────────────────── Optional email ───────────────────────────── */

export function EmailForm({ email, verified, pending }: { email: string | null; verified: boolean; pending: string | null }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setMsg({ tone: "err", text: "Enter a valid email address." }); input.current?.focus(); return; }
    setBusy(true); setMsg(null);
    const r = await api("/api/account/email", "POST", { email: v });
    setBusy(false);
    if (!r.ok) { setMsg({ tone: "err", text: errText(r, "Could not start verification.") }); input.current?.focus(); return; }
    const status = String(r.data.status);
    setMsg({ tone: status === "SENT" ? "ok" : status === "SKIPPED" ? "warn" : "err", text: String(r.data.message ?? "") });
    if (status === "SENT") { setValue(""); router.refresh(); }
  }
  const invalid = msg?.tone === "err";
  return (
    <div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-dim">Email on your account</dt><dd className="break-all text-silver">{email ?? <span className="text-mute">None</span>}{email && <span className={`badge ml-2 ${verified ? "badge-ok" : "badge-warn"}`}>{verified ? "Verified" : "Not verified"}</span>}</dd></div>
        {pending && pending !== (verified ? email : null) && <div className="min-w-0"><dt className="text-dim">Waiting for verification</dt><dd className="break-all text-silver">{pending}</dd></div>}
      </dl>
      <form onSubmit={submit} noValidate className="mt-4">
        <label className="label" htmlFor={id}>{email ? "Change email address" : "Add an email address (optional)"}</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input ref={input} id={id} type="email" inputMode="email" autoComplete="email" className="input min-w-0 sm:max-w-sm" maxLength={200} value={value} aria-invalid={invalid} aria-describedby={`${id}-h ${id}-m`} onChange={(e) => { setValue(e.target.value); if (invalid) setMsg(null); }} placeholder="you@example.com" />
          <button type="submit" className="btn btn-primary" disabled={busy || !value.trim()}>{busy ? "Sending…" : "Send verification link"}</button>
        </div>
        <p id={`${id}-h`} className="hint">We email a link that expires in 24 hours. The address is only used for notifications you opt in to and for support replies.</p>
        <p id={`${id}-m`} aria-live="polite" className="mt-2 text-sm">{msg && <span role={msg.tone === "ok" ? "status" : "alert"} className={msg.tone === "ok" ? "text-ok" : msg.tone === "warn" ? "text-warn" : "text-danger"}>{msg.text}</span>}</p>
      </form>
      {(email || pending) && <div className="mt-2"><ApiButton url="/api/account/email" method="DELETE" label="Remove email address" confirm="Remove the email address from your account? Email notifications will stop." confirmLabel="Remove" className="btn btn-danger btn-sm" fail="Could not remove the email address." /></div>}
    </div>
  );
}

/* ───────────────────────────── Account deletion ───────────────────────────── */

export function DeleteAccount({ phrase }: { phrase: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { if (done) doneRef.current?.focus(); }, [done]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (value.trim() !== phrase) { setErr(`Type ${phrase} exactly to confirm.`); input.current?.focus(); return; }
    setBusy(true); setErr(null);
    const r = await api("/api/account/delete", "POST", { confirm: value.trim() });
    if (!r.ok) { setBusy(false); setErr(errText(r, "Your account could not be deleted. Nothing was changed.")); input.current?.focus(); return; }
    setDone(true);
  }
  if (done) {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="rounded-xl border border-line-2 p-4 outline-none">
        <p className="font-semibold text-silver">Your account has been deleted.</p>
        <p className="mt-1 text-sm text-mute">Your private data was removed and you have been signed out on every device.</p>
        {/* A full page load on purpose: it clears every piece of signed-in client state. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="btn btn-ghost mt-3" href="/">Go to the homepage</a>
      </div>
    );
  }
  if (!open) return <button type="button" className="btn btn-danger" onClick={() => setOpen(true)}>Delete my account…</button>;
  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-[#7a2d3a] p-4">
      <p className="text-sm text-[#ffd4d4]">This permanently deletes your cases and notes, watchlist, saved configurations and notifications, signs you out everywhere and anonymises your account. It cannot be undone, and you will not be able to sign in again with this Steam account without contacting support.</p>
      <label className="label mt-3" htmlFor={id}>Type <span className="mono text-silver">{phrase}</span> to confirm</label>
      <input ref={input} id={id} className="input mono sm:max-w-sm" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={value} aria-invalid={!!err} aria-describedby={`${id}-e`} onChange={(e) => { setValue(e.target.value); setErr(null); }} />
      <p id={`${id}-e`} className="mt-2 min-h-5 text-sm">{err && <span role="alert" className="text-danger">{err}</span>}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" className="btn btn-danger" disabled={busy || value.trim() !== phrase}>{busy ? "Deleting…" : "Permanently delete my account"}</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setOpen(false); setValue(""); setErr(null); }}>Cancel</button>
      </div>
    </form>
  );
}
