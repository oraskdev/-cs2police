"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CaseActions({ id, status, steamId, watched }: { id: string; status: string; steamId: string; watched: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [isWatched, setWatched] = useState(watched);

  async function act(action: string) {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/cases/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? "Action failed.");
    router.refresh();
  }
  async function del() {
    setBusy(true);
    const r = await fetch(`/api/cases/${id}`, { method: "DELETE" });
    setBusy(false);
    if (!r.ok) return setErr("Could not delete the case.");
    router.push("/dashboard");
  }
  async function watch() {
    setBusy(true); setErr(null);
    const r = await fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: steamId }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? "Could not add to watchlist.");
    setWatched(true);
  }
  return (
    <div className="mt-3 grid gap-2">
      {status === "PREPARED" && <button className="btn btn-primary" disabled={busy} onClick={() => act("mark_submitted")}>I submitted this in Steam</button>}
      {status === "USER_MARKED_SUBMITTED" && <button className="btn btn-ghost" disabled={busy} onClick={() => act("unmark_submitted")}>Undo “submitted”</button>}
      {status !== "ARCHIVED" ? <button className="btn btn-ghost" disabled={busy} onClick={() => act("archive")}>Archive case</button> : <button className="btn btn-ghost" disabled={busy} onClick={() => act("unarchive")}>Restore from archive</button>}
      <button className="btn btn-ghost" disabled={busy || isWatched} onClick={watch}>{isWatched ? "On your watchlist" : "Watch for public ban changes"}</button>
      {!confirmDel ? <button className="btn btn-danger" disabled={busy} onClick={() => setConfirmDel(true)}>Delete case…</button> : (
        <div className="rounded-xl border border-[#7a2d3a] p-3">
          <p className="text-sm text-[#ffd4d4]">Permanently delete this case and its notes? This cannot be undone.</p>
          <div className="mt-2 flex gap-2"><button className="btn btn-danger btn-sm" disabled={busy} onClick={del}>Yes, delete</button><button className="btn btn-ghost btn-sm" onClick={() => setConfirmDel(false)}>Cancel</button></div>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  );
}
