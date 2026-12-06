"use client";
import { useState } from "react";
import { track } from "@/components/client-ui";

type Player = { playerId: string; nickname: string; country: string | null; avatar: string | null; profileUrl: string; verified: boolean | null; cs2: { skillLevel: number | null; elo: number | null; region: string | null } | null };
type Data = { steamId: string; player: Player; stats: { label: string; value: string }[] | null; fetchedAt: string };
const NA = <span className="text-mute">Not provided by FACEIT</span>;

function FaceitTool({ slug, stats }: { slug: string; stats: boolean }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);

  async function go() {
    setBusy(true); setError(null); setData(null);
    try {
      const r = await fetch("/api/faceit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: input.trim(), stats }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error ?? "FACEIT data is unavailable right now.");
      else { setData(j as Data); track("tool_complete", slug); }
    } catch { setError("Network error. Check your connection and try again."); }
    setBusy(false);
  }

  const p = data?.player;
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void go(); }} noValidate>
        <label htmlFor="fc-in" className="label">Steam profile URL, custom URL or SteamID64</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="fc-in" className="input mono flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://steamcommunity.com/profiles/7656119…" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} aria-describedby="fc-msg" aria-invalid={!!error} />
          <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>{busy ? "Looking up…" : stats ? "Show FACEIT stats" : "Find FACEIT profile"}</button>
        </div>
        <p id="fc-msg" className={`mt-2 text-sm ${error ? "text-danger" : "text-dim"}`} role={error ? "alert" : undefined}>{error ?? "We look up the Steam account, then ask FACEIT’s official Data API whether a CS2 profile is linked to it."}</p>
      </form>

      {p && data && (
        <div className="mt-6 border-t border-line pt-6" aria-live="polite">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="display text-xl font-semibold text-silver">{p.nickname}</p>
              <p className="mono text-sm text-mute">Steam {data.steamId}{p.country ? ` · ${p.country}` : ""}</p>
            </div>
            <a className="btn btn-ghost btn-sm ml-auto" href={p.profileUrl} target="_blank" rel="noopener nofollow">Open on FACEIT</a>
          </div>
          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="panel p-4"><dt className="eyebrow">CS2 skill level</dt><dd className="mono mt-1 text-2xl text-silver">{p.cs2?.skillLevel ?? NA}</dd></div>
            <div className="panel p-4"><dt className="eyebrow">CS2 Elo</dt><dd className="mono mt-1 text-2xl text-silver">{p.cs2?.elo ?? NA}</dd></div>
            <div className="panel p-4"><dt className="eyebrow">Region</dt><dd className="mono mt-1 text-2xl text-silver">{p.cs2?.region ?? NA}</dd></div>
          </dl>
          {!p.cs2 && <p className="mt-3 text-sm text-mute">This FACEIT account exists but FACEIT returned no CS2 game profile for it.</p>}
          {stats && (
            data.stats ? (
              <div className="table-wrap mt-5">
                <table className="table">
                  <caption className="sr-only">Lifetime CS2 statistics reported by FACEIT</caption>
                  <thead><tr><th scope="col">Lifetime statistic (FACEIT’s label)</th><th scope="col">Value</th></tr></thead>
                  <tbody>{data.stats.map((s) => <tr key={s.label}><td>{s.label}</td><td className="mono">{s.value}</td></tr>)}</tbody>
                </table>
              </div>
            ) : <p className="mt-5 text-sm text-mute">FACEIT returned no lifetime CS2 statistics for this player. Nothing is shown rather than guessing.</p>
          )}
          <p className="mt-4 text-sm text-dim">Source: FACEIT Data API, fetched {data.fetchedAt.slice(0, 16).replace("T", " ")} UTC. Values are shown exactly as FACEIT reports them. A FACEIT level or statistic is not evidence of cheating or of fair play.</p>
        </div>
      )}
    </div>
  );
}

export function FaceitFinder() { return <FaceitTool slug="faceit-profile-finder" stats={false} />; }
export function FaceitStatsTool() { return <FaceitTool slug="faceit-stats" stats />; }
