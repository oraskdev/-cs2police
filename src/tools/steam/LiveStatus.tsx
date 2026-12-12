"use client";
import { useEffect, useState } from "react";

type Status = { available: boolean; ts: string | null; status: null | { services: Record<string, string>; matchmaking: null | { scheduler?: string; onlineServers?: number; onlinePlayers?: number; searchingPlayers?: number; searchSecondsAvg?: number }; datacenters: { name: string; capacity: string; load: string }[] } };
type Players = { available: boolean; players: number | null; ts: string | null; history: { ts: string; value: number }[] };

const nf = new Intl.NumberFormat("en-US");
const tone = (v: string) => (/normal|idle|low|full/i.test(v) ? "badge-ok" : /delayed|medium|high|surge/i.test(v) ? "badge-warn" : /offline|critical/i.test(v) ? "badge-danger" : "");
const ago = (ts: string | null) => (ts ? `${Math.max(0, Math.round((Date.now() - Date.parse(ts)) / 1000))}s ago` : "—");

function useJson<T>(url: string, everyMs: number): { data: T | null; failed: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    const load = () => fetch(url).then((r) => r.json()).then((j) => { if (on) { setData(j); setFailed(false); } }).catch(() => on && setFailed(true));
    load();
    const id = setInterval(() => { if (document.visibilityState === "visible") load(); }, everyMs);
    return () => { on = false; clearInterval(id); };
  }, [url, everyMs]);
  return { data, failed };
}

export function ServerStatus() {
  return <div className="live-tool-list"><ServerStatusContent /></div>;
}

function ServerStatusContent() {
  const { data, failed } = useJson<Status>("/api/steam/status", 60_000);
  if (failed) return <p role="alert" className="text-danger">Could not reach our status endpoint. Check your connection.</p>;
  if (!data) return <p className="text-mute" role="status">Loading the latest status from Steam…</p>;
  if (!data.available || !data.status) return <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">Status unavailable — Valve’s status API did not return data. We do not guess: check again shortly.</p>;
  const s = data.status;
  const svc: [string, string | undefined][] = [["Steam sessions logon", s.services.SessionsLogon], ["Steam Community", s.services.SteamCommunity], ["Player inventories (economy)", s.services.IEconItems], ["Leaderboards", s.services.Leaderboards]];
  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-mute"><span className="live-dot" aria-hidden="true" /> Reported by Valve’s game coordinator · updated {ago(data.ts)}</p>
        <span className={`badge ${tone(s.matchmaking?.scheduler ?? "")}`}>Matchmaking: {s.matchmaking?.scheduler || "unknown"}</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {svc.map(([name, v]) => (
          <div key={name} className="rounded-xl border border-line p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-dim">{name}</p>
            <p className="mt-1"><span className={`badge ${tone(v ?? "")}`}>{v ?? "not reported"}</span></p>
          </div>
        ))}
      </div>
      {s.matchmaking && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([["Online servers", s.matchmaking.onlineServers], ["Players online (matchmaking)", s.matchmaking.onlinePlayers], ["Players searching", s.matchmaking.searchingPlayers], ["Average search time (s)", s.matchmaking.searchSecondsAvg]] as [string, number | undefined][]).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-dim">{k}</p>
              <p className="mono mt-1 text-xl font-bold">{typeof v === "number" ? nf.format(v) : "not reported"}</p>
            </div>
          ))}
        </div>
      )}
      {s.datacenters.length > 0 && (
        <div className="table-wrap mt-5">
          <table className="table">
            <caption className="sr-only">Valve datacenter capacity and load</caption>
            <thead><tr><th scope="col">Datacenter</th><th scope="col">Capacity</th><th scope="col">Load</th></tr></thead>
            <tbody>
              {s.datacenters.sort((a, b) => a.name.localeCompare(b.name)).map((d) => (
                <tr key={d.name}><td>{d.name}</td><td><span className={`badge ${tone(d.capacity)}`}>{d.capacity}</span></td><td><span className={`badge ${tone(d.load)}`}>{d.load}</span></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Spark({ points }: { points: { ts: string; value: number }[] }) {
  if (points.length < 3) return <p className="mt-4 text-sm text-dim">The trend chart appears once we have collected enough samples (one every few minutes).</p>;
  const vs = points.map((p) => p.value);
  const min = Math.min(...vs), max = Math.max(...vs), span = max - min || 1;
  const t0 = Date.parse(points[0].ts), t1 = Date.parse(points[points.length - 1].ts), tspan = t1 - t0 || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${(((Date.parse(p.ts) - t0) / tspan) * 600).toFixed(1)},${(110 - ((p.value - min) / span) * 100).toFixed(1)}`).join(" ");
  return (
    <figure className="mt-5">
      <svg viewBox="0 0 600 120" className="h-32 w-full" role="img" aria-label={`CS2 concurrent players over the sampled period, from ${nf.format(min)} to ${nf.format(max)}`} preserveAspectRatio="none">
        <path d={`${d} L600,120 L0,120 Z`} fill="rgba(66,141,255,.12)" />
        <path d={d} fill="none" stroke="#428DFF" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-dim"><span>Low {nf.format(min)}</span><span>{points.length} samples since {new Date(t0).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span><span>High {nf.format(max)}</span></figcaption>
    </figure>
  );
}

export function PlayerCount() {
  return <div className="min-h-[23rem] sm:min-h-[19rem]"><PlayerCountContent /></div>;
}

function PlayerCountContent() {
  const { data, failed } = useJson<Players>("/api/steam/players", 120_000);
  if (failed) return <p role="alert" className="text-danger">Could not reach our player-count endpoint.</p>;
  if (!data) return <p className="text-mute" role="status">Loading the current player count from Steam…</p>;
  if (!data.available || data.players === null) return <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">Player count unavailable — Steam did not return a number. We do not show estimates.</p>;
  return (
    <div aria-live="polite">
      <p className="flex items-center gap-2 text-sm text-mute"><span className="live-dot" aria-hidden="true" /> Players in Counter-Strike 2 right now · updated {ago(data.ts)}</p>
      <p className="display mono mt-2 text-5xl font-bold text-silver md:text-6xl">{nf.format(data.players)}</p>
      <p className="mt-1 text-sm text-dim">Source: Steam Web API, app 730. Counts everyone running the game, including idle clients and non-matchmaking modes.</p>
      <Spark points={data.history} />
    </div>
  );
}
