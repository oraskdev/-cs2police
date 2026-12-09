"use client";

import { useState } from "react";
import { api } from "@/components/community/api";

const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

export function CreateTournament() {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vis, setVis] = useState("PRIVATE");
  return (
    <form className="mt-3 grid gap-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(null);
      const f = new FormData(e.currentTarget);
      const g = (k: string) => String(f.get(k) ?? "");
      try {
        const r = await api<{ id: string }>("/api/tournaments", { method: "POST", body: JSON.stringify({
          name: g("name"), description: g("description"), format: g("format"), visibility: vis, openRegistration: vis === "PUBLIC" && f.get("open") === "on",
          maxEntries: Number(g("max")), bestOf: Number(g("bo")), date: g("date") || null, time: g("time") || null, timezone: g("tz") || "UTC",
        }) });
        window.location.href = `/tournaments/${r.id}`;
      } catch (x) { setErr((x as Error).message); setBusy(false); }
    }}>
      <div><label className="label" htmlFor="nt-name">Name</label><input id="nt-name" name="name" className="input" required minLength={3} maxLength={60} /></div>
      <div><label className="label" htmlFor="nt-format">Format</label><select id="nt-format" name="format" className="select"><option value="SINGLE_ELIM">Single elimination</option><option value="DOUBLE_ELIM">Double elimination</option><option value="ROUND_ROBIN">Round robin</option></select></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="nt-max">Max entries</label><input id="nt-max" name="max" type="number" min={2} max={64} defaultValue={8} className="input" /></div>
        <div><label className="label" htmlFor="nt-bo">Best of</label><select id="nt-bo" name="bo" className="select"><option value="1">1</option><option value="3">3</option><option value="5">5</option></select></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="nt-date">Start date (optional)</label><input id="nt-date" name="date" type="date" className="input" /></div>
        <div><label className="label" htmlFor="nt-time">Start time</label><input id="nt-time" name="time" type="time" className="input" /></div>
      </div>
      <div><label className="label" htmlFor="nt-tz">Time zone</label><input id="nt-tz" name="tz" className="input" defaultValue={tz()} maxLength={64} /></div>
      <div><label className="label" htmlFor="nt-desc">Description and rules</label><textarea id="nt-desc" name="description" className="textarea" maxLength={2000} /></div>
      <fieldset className="grid gap-2"><legend className="label">Visibility</legend>
        <label className="flex gap-2 text-sm"><input type="radio" name="vis" checked={vis === "PRIVATE"} onChange={() => setVis("PRIVATE")} /><span><strong>Private</strong> <span className="text-mute">only you, entered players and invited players can open it</span></span></label>
        <label className="flex gap-2 text-sm"><input type="radio" name="vis" checked={vis === "PUBLIC"} onChange={() => setVis("PUBLIC")} /><span><strong>Public result page</strong> <span className="text-mute">anyone with the link can follow it; search engines may index it only once it is completed</span></span></label>
        {vis === "PUBLIC" && <label className="ml-6 flex gap-2 text-sm"><input type="checkbox" name="open" />Let signed-in players register themselves or their team</label>}
      </fieldset>
      <p aria-live="polite" className="text-sm text-[#ffd4d4]">{err}</p>
      <div><button className="btn btn-primary" disabled={busy}>Create tournament</button></div>
    </form>
  );
}
