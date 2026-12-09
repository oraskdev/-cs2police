"use client";

import { useState } from "react";
import { api } from "@/components/community/api";

export function JoinButton({ token }: { token: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4">
      <button className="btn btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { const r = await api<{ teamId: string }>("/api/teams/join", { method: "POST", body: JSON.stringify({ token }) }); window.location.href = `/teams/${r.teamId}`; }
        catch (e) { setErr((e as Error).message); setBusy(false); }
      }}>Join team</button>
      <p aria-live="polite" className="mt-2 text-sm text-[#ffd4d4]">{err}</p>
    </div>
  );
}
