"use client";
import Link from "next/link";
import { useState } from "react";

async function post(url: string, data: unknown): Promise<{ ok: boolean; error?: string; next?: string }> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, next: j.next } : { ok: false, error: j.error ?? "Something went wrong. Try again." };
  } catch { return { ok: false, error: "Network error. Try again." }; }
}

export function LoginForm() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); const r = await post("/api/admin/auth/login", { email, password }); if (r.ok) location.href = r.next ?? "/admin"; else { setBusy(false); setErr(r.error!); } }}>
      <div><label htmlFor="al-email" className="label">Email</label><input id="al-email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoFocus /></div>
      <div><label htmlFor="al-pw" className="label">Password</label><input id="al-pw" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} /></div>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</button>
      <p className="text-sm"><Link className="text-blue-2 underline underline-offset-2" href="/admin/forgot">Forgot password?</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState(""), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  if (sent) return <p className="text-sm text-[#cdd8ea]" role="status">If that address belongs to the administrator account, a reset link has been sent. It is valid for 30 minutes.</p>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await post("/api/admin/auth/forgot", { email }); setSent(true); }}>
      <div><label htmlFor="af-email" className="label">Administrator email</label><input id="af-email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoFocus /></div>
      <button className="btn btn-primary w-full" disabled={busy || !email}>{busy ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

function NewPasswordFields({ a, b, setA, setB }: { a: string; b: string; setA: (v: string) => void; setB: (v: string) => void }) {
  return (
    <>
      <div><label htmlFor="np-a" className="label">New password</label><input id="np-a" className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={200} value={a} onChange={(e) => setA(e.target.value)} aria-describedby="np-hint" /><p id="np-hint" className="hint">At least 12 characters. A long passphrase or a password manager works best.</p></div>
      <div><label htmlFor="np-b" className="label">Repeat new password</label><input id="np-b" className="input" type="password" autoComplete="new-password" required maxLength={200} value={b} onChange={(e) => setB(e.target.value)} /></div>
      {b && a !== b && <p className="text-sm text-danger">The two passwords do not match.</p>}
    </>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [a, setA] = useState(""), [b, setB] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  if (done) return <p className="text-sm text-[#cdd8ea]" role="status">Password changed. <Link className="text-blue-2 underline" href="/admin/login">Sign in</Link> with the new password and your authenticator code.</p>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); const r = await post("/api/admin/auth/reset", { token, password: a }); setBusy(false); if (r.ok) setDone(true); else setErr(r.error!); }}>
      <NewPasswordFields a={a} b={b} setA={setA} setB={setB} />
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy || a.length < 12 || a !== b}>{busy ? "Saving…" : "Set new password"}</button>
    </form>
  );
}

export function ChangePasswordForm({ forced = false }: { forced?: boolean }) {
  const [cur, setCur] = useState(""), [a, setA] = useState(""), [b, setB] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  if (done) return <p className="text-sm text-[#cdd8ea]" role="status">Password changed. Other sessions of this account were signed out.</p>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); const r = await post("/api/admin/auth/password", { current: cur, next: a }); if (r.ok) { if (forced) location.href = "/admin"; else { setBusy(false); setDone(true); } } else { setBusy(false); setErr(r.error!); } }}>
      <div><label htmlFor="cp-cur" className="label">{forced ? "Initial password" : "Current password"}</label><input id="cp-cur" className="input" type="password" autoComplete="current-password" required maxLength={200} value={cur} onChange={(e) => setCur(e.target.value)} autoFocus={forced} /></div>
      <NewPasswordFields a={a} b={b} setA={setA} setB={setB} />
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy || !cur || a.length < 12 || a !== b}>{busy ? "Saving…" : forced ? "Set password and continue" : "Change password"}</button>
    </form>
  );
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <ul className="mono grid grid-cols-2 gap-2 rounded-xl border border-line p-4 text-sm text-silver">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
      <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={async () => { try { await navigator.clipboard.writeText(codes.join("\n")); setCopied(true); } catch {} }}>{copied ? "Copied" : "Copy codes"}</button>
      <p className="mt-2 text-xs text-dim">Each code works once, in place of an authenticator code. They are shown only now: store them somewhere safe, away from this device.</p>
    </div>
  );
}

export function RegenerateRecoveryCodes() {
  const [codes, setCodes] = useState<string[] | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  if (codes) return <RecoveryCodes codes={codes} />;
  return (
    <div>
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        const r = await fetch("/api/admin/mfa/recovery", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        const j = await r.json().catch(() => ({})); setBusy(false);
        if (r.ok) setCodes(j.recoveryCodes); else setErr(j.code === "reauth_required" ? "Enter a fresh authenticator code first: open Two-factor verification, verify, then come back." : j.error ?? "Could not create new codes.");
      }}>{busy ? "Working…" : "Create new recovery codes"}</button>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err} {err.startsWith("Enter") && <Link className="underline" href="/admin/mfa">Verify now</Link>}</p>}
      <p className="mt-2 text-xs text-dim">Creating new codes cancels all old ones.</p>
    </div>
  );
}
