"use client";
import { useState } from "react";

export function RevokeButton({ id, onDone, small = true }: { id: string; onDone?: () => void; small?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function revoke() {
    if (!confirm("Revoke this share link? Anyone who has it will get a 404, and the image stops loading.")) return;
    setBusy(true); setErr(null);
    const r = await fetch(`/api/cards/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!r.ok) { setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Could not revoke."); return; }
    if (onDone) onDone(); else location.reload();
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={`btn btn-ghost ${small ? "btn-sm" : ""} text-red-300`} disabled={busy} onClick={revoke}>Revoke link</button>
      {err && <span role="alert" className="text-sm text-red-300">{err}</span>}
    </span>
  );
}
