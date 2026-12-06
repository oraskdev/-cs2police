"use client";
import { useState } from "react";

/** Opt-in notification toggle for one of the user's own watchlist entries. */
export function MonitorToggle({ id, initial }: { id: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function toggle(next: boolean) {
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/watchlist/${id}`, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notify: next }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Could not update notifications.");
      setOn(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not update notifications.");
    }
    setBusy(false);
  }
  return (
    <div>
      <label htmlFor={`mon-${id}`} className="flex min-h-11 cursor-pointer items-start gap-3">
        <input id={`mon-${id}`} type="checkbox" className="mt-0.5 shrink-0" checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
        <span className="min-w-0 text-sm text-[#cdd8ea]">Notify me when the public ban record changes<span className="block text-xs text-dim">Off by default. Delivery by email also needs a verified email address on your account.</span></span>
      </label>
      <p aria-live="polite" className="text-sm">{err ? <span role="alert" className="text-danger">{err}</span> : null}</p>
    </div>
  );
}
