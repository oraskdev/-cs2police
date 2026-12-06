"use client";
import { useEffect, useState } from "react";

type State = { enabled: boolean; verified?: boolean; secret?: string; qr?: string };

export function MfaForm() {
  const [st, setSt] = useState<State | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/admin/mfa").then((r) => r.json()).then(setSt).catch(() => setErr("Could not load two-factor status.")); }, []);
  if (!st) return <p className="text-mute" role="status">{err ?? "Loading…"}</p>;
  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(null);
      const r = await fetch("/api/admin/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      setBusy(false);
      if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? "Verification failed.");
      location.href = "/admin";
    }}>
      {!st.enabled && st.qr && (
        <div className="mb-4">
          <p className="text-sm text-[#cdd8ea]">1. Scan this QR code with an authenticator app (Aegis, 1Password, Google Authenticator…).</p>
          <img src={st.qr} alt="QR code for authenticator enrolment" width={220} height={220} className="mx-auto my-3 rounded-lg" />
          <p className="text-xs text-dim">Or enter this key manually: <span className="mono break-all text-silver">{st.secret}</span></p>
          <p className="mt-3 text-sm text-[#cdd8ea]">2. Enter the 6-digit code it shows to finish.</p>
        </div>
      )}
      <label htmlFor="mfa-code" className="label">Authenticator code</label>
      <input id="mfa-code" className="input mono text-center text-xl tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      <button className="btn btn-primary mt-4 w-full" disabled={busy || code.length !== 6}>{busy ? "Verifying…" : st.enabled ? "Verify" : "Enable two-factor & continue"}</button>
    </form>
  );
}
