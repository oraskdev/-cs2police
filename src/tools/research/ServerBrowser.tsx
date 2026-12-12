"use client";
import { useEffect, useId, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import { REGIONS, connectUrl, sortServers, type Server, type SortKey } from "./servers.logic";

const SLUG = "cs2-community-server-browser";
type Resp = { available: boolean; reason?: string; message?: string; servers: Server[]; fetchedAt?: string; cached?: boolean; error?: string };
type Form = { map: string; name: string; region: string; notFull: boolean; notEmpty: boolean; secure: boolean };

export default function ServerBrowser() {
  return <div className="live-tool-list"><ServerBrowserContent /></div>;
}

function ServerBrowserContent() {
  const uid = useId();
  const [form, setForm] = useState<Form>({ map: "", name: "", region: "", notFull: true, notEmpty: true, secure: true });
  const [resp, setResp] = useState<Resp | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "players", dir: "desc" });
  const done = useRef(false);

  async function load(f: Form) {
    setLoading(true); setError(null);
    const qs = new URLSearchParams();
    if (f.map.trim()) qs.set("map", f.map.trim());
    if (f.name.trim()) qs.set("name", f.name.trim());
    if (f.region !== "") qs.set("region", f.region);
    if (f.notFull) qs.set("notFull", "1");
    if (f.notEmpty) qs.set("notEmpty", "1");
    if (f.secure) qs.set("secure", "1");
    try {
      const r = await fetch(`/api/research/servers?${qs}`);
      const j = (await r.json()) as Resp;
      if (!r.ok) { setError(j.error ?? "The server list could not be loaded."); return; }
      setResp(j);
      if (j.available && !done.current) { done.current = true; track("tool_complete", SLUG); }
    } catch { setError("Could not reach our server list endpoint. Check your connection."); }
    finally { setLoading(false); }
  }

  // Load the default query once on mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(form); }, []);

  const set = (p: Partial<Form>) => setForm((x) => ({ ...x, ...p }));
  const header = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="font-semibold underline-offset-4 hover:underline" onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }))}>
        {label}{sort.key === key ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );
  const rows = resp?.available ? sortServers(resp.servers, sort.key, sort.dir) : [];

  return (
    <div className="min-w-0">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void load(form); }}>
        <div><label className="label" htmlFor={`${uid}-map`}>Map</label><input id={`${uid}-map`} className="input mono" placeholder="e.g. de_mirage" value={form.map} onChange={(e) => set({ map: e.target.value })} autoComplete="off" spellCheck={false} /></div>
        <div><label className="label" htmlFor={`${uid}-name`}>Server name contains</label><input id={`${uid}-name`} className="input" placeholder="e.g. retake, surf, 128" value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></div>
        <div>
          <label className="label" htmlFor={`${uid}-region`}>Region (self-reported)</label>
          <select id={`${uid}-region`} className="select" value={form.region} onChange={(e) => set({ region: e.target.value })}>
            <option value="">Any region</option>
            {Object.entries(REGIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2 lg:col-span-3">
          <legend className="sr-only">Server filters</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notFull} onChange={(e) => set({ notFull: e.target.checked })} /> Not full</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notEmpty} onChange={(e) => set({ notEmpty: e.target.checked })} /> Not empty</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.secure} onChange={(e) => set({ secure: e.target.checked })} /> VAC-secured only</label>
        </fieldset>
        <div className="sm:col-span-2 lg:col-span-3"><button type="submit" className="btn btn-primary" disabled={loading}>{loading ? "Loading…" : "Search servers"}</button></div>
      </form>

      <div className="mt-5" aria-live="polite">
        {error ? <p role="alert" className="text-danger">{error}</p>
          : !resp ? <p role="status" className="text-mute">Loading the server list from Steam…</p>
          : !resp.available ? <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">Server list unavailable: {resp.message} We do not show cached or third-party lists instead.</p>
          : rows.length === 0 ? <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">No CS2 dedicated server matches these filters right now. Try removing the map or name filter.</p>
          : (
            <>
              <p className="text-sm text-dim">{rows.length} server{rows.length === 1 ? "" : "s"} (max 100) · from the Steam Web API{resp.fetchedAt ? ` at ${new Date(resp.fetchedAt).toLocaleTimeString()}` : ""}{resp.cached ? " (cached up to 60 s)" : ""}</p>
              <div className="table-wrap mt-2">
                <table className="table">
                  <caption className="sr-only">CS2 community servers</caption>
                  <thead><tr>{header("name", "Server")}{header("map", "Map")}{header("players", "Players")}<th scope="col">Region</th><th scope="col">Connect</th></tr></thead>
                  <tbody>
                    {rows.map((s) => {
                      const url = connectUrl(s);
                      return (
                        <tr key={s.addr}>
                          <td className="max-w-[22rem] break-words">{s.name}{s.secure ? <span className="badge badge-ok ml-2">VAC</span> : null}<div className="mono text-xs text-dim">{s.addr}</div></td>
                          <td className="mono">{s.map || "—"}</td>
                          <td className="mono">{s.players}/{s.maxPlayers}{s.bots ? <span className="text-xs text-dim"> ({s.bots} bots)</span> : null}</td>
                          <td>{REGIONS[s.region] ?? s.region}</td>
                          <td>{url ? <a className="btn btn-ghost btn-sm" href={url} rel="nofollow">Connect</a> : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-dim">Player counts, names and regions are reported by each server and may be inaccurate. Connect opens Steam with the official steam://connect link; check a server’s rules before joining.</p>
            </>
          )}
      </div>
    </div>
  );
}
