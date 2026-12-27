"use client";

import Link from "next/link";
import { track } from "@/components/client-ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { reviewPlayers, killReasons, killTime, explainContext } from "@/lib/demo/review";
import type { DemoResult, PlayerStats, TeamKey } from "@/lib/demo/analyze";
import { MODES } from "@/lib/match-review";
import { STATUS_LABEL, mapName } from "../DemoUploads";

export type DemoView = {
  id: string; status: string; progress: number; error: string | null; fileName: string; sizeBytes: number; map: string | null; rounds: number | null;
  scoreOwn: number | null; scoreOpp: number | null; ownFound: boolean; createdAt: string; finishedAt: string | null; matchRecordId: string | null;
  result: DemoResult | null; fileModifiedAt: string | null; matchRecordExists: boolean;
};

const fmt = (v: number | null | undefined, suffix = "") => (v == null ? "—" : `${v}${suffix}`);
const util = (p: PlayerStats) => p.utility.flash + p.utility.he + p.utility.smoke + p.utility.molotov;

function ReportPlayer({ id,slot,name }: {id:string;slot:number;name:string}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function prepare() {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/me/demos/"+encodeURIComponent(id)+"/report", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({slot}),
      });
      if (!res.ok) throw new Error();
      const draft = await res.json();
      sessionStorage.setItem("cs2p:private-draft:v1", JSON.stringify({...draft,fromDemo:true,until:Date.now()+900000}));
      track("demo_report_review","cs2-cheat-checker");
      window.location.assign("/report-now?restore=1");
    } catch {
      setError("No direct link available. Links expire after 24 hours and need a verified Steam player and browser storage.");
      setBusy(false);
    }
  }
  return <div className="mt-4 space-y-2">
    <p className="hint">Review the replay first. Proceed only if you personally observed a possible violation.</p>
    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void prepare()}>
      {busy ? "Opening draft…" : "Review report for "+name}
    </button>
    {error && <p role="alert" className="text-sm text-mute">{error} <Link href="/report-now" className="underline">Open report tool</Link></p>}
  </div>;
}

export function DemoResultView({ initial }: { initial: DemoView }) {
  const [d, setD] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<string>("premier");
  const [round, setRound] = useState<number | "all">("all");
  const router = useRouter();

  const reload = useCallback(async () => {
    const r = await fetch(`/api/me/demos/${d.id}`, { cache: "no-store" });
    if (r.ok) setD((await r.json()) as DemoView);
  }, [d.id]);
  const pending = d.status === "queued" || d.status === "parsing";
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => void reload(), 2500);
    return () => clearInterval(t);
  }, [pending, reload]);

  async function del() {
    if (!confirm("Delete this analysis? This cannot be undone.")) return;
    const r = await fetch(`/api/me/demos/${d.id}`, { method: "DELETE" });
    if (r.ok) router.push("/match-review/demos"); else setErr("Could not delete it. Please try again.");
  }
  async function createRecord() {
    setErr(null);
    const r = await fetch(`/api/me/demos/${d.id}/match-record`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) setErr(j.error ?? "Could not create the match record."); else await reload();
  }

  const res = d.result;
  const reviews = useMemo(() => res ? reviewPlayers(res) : [], [res]);
  useEffect(() => { if (res) track("demo_review_open","cs2-cheat-checker"); },[res]);
  const [expired,setExpired] = useState(false);
  useEffect(()=>{
    if (!d.finishedAt) return;
    const remaining = Date.parse(d.finishedAt)+86400000-Date.now();
    const timer = setTimeout(()=>setExpired(true),Math.max(0,remaining));
    return ()=>clearTimeout(timer);
  },[d.finishedAt]);
  const youTeam = res?.you?.team ?? null;
  const teamName = useCallback((k: TeamKey | null) => (k === null ? "—" : youTeam ? (k === youTeam ? "Your team" : "Opponents") : `Team ${k} (started ${k === "A" ? "CT" : "T"})`), [youTeam]);
  const kills = useMemo(() => (res ? res.kills.filter((k) => round === "all" || k.round === round) : []), [res, round]);

  if (!res) {
    return (
      <section className="panel mt-4 p-5" aria-live="polite">
        <h1 className="text-2xl font-bold">{d.fileName}</h1>
        <p className="mt-2 text-mute">Status: <strong className={d.status === "failed" ? "text-danger" : "text-silver"}>{STATUS_LABEL[d.status] ?? d.status}</strong></p>
        {pending && <div className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-[#0B111B]" role="progressbar" aria-valuenow={d.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Analysis progress"><div className="h-full bg-[#428DFF] transition-all" style={{ width: `${d.progress}%` }} /></div>}
        {d.error && <p className="mt-3 text-sm text-mute">{d.error}</p>}
        <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => void del()}>Delete</button>
      </section>
    );
  }

  const me = res.players.find((p) => p.isYou) ?? null;
  const teams: TeamKey[] = youTeam === "B" ? ["B", "A"] : ["A", "B"];
  const winClass = (w: TeamKey | null) => (w === null ? "border-line text-dim" : youTeam ? (w === youTeam ? "border-[#2f6f4a] bg-[rgba(34,197,94,.12)] text-[#bbf7d0]" : "border-[#7a2d3a] bg-[rgba(255,107,107,.1)] text-[#ffd4d4]") : w === "A" ? "border-[#428DFF] text-[#cfe1ff]" : "border-line-2 text-silver");

  return (
    <div className="mt-4 space-y-6">
      <header>
        <h1 className="text-2xl font-bold md:text-3xl">{mapName(res.map)} · {res.score ? `${res.score.you}:${res.score.opponents}` : `${res.teams[0].score}:${res.teams[1].score}`}</h1>
        <p className="mt-1 text-sm text-mute">
          {res.rounds} rounds · {d.fileName}
          {d.fileModifiedAt ? ` · file date ${new Date(d.fileModifiedAt).toLocaleDateString()}` : ""} · analysed {new Date(d.finishedAt ?? d.createdAt).toLocaleString()}
        </p>
        <p className="hint mt-2">Statistics read from the demo file. Names are as recorded in the demo. Your analysis is private. No reports or bans are triggered.</p>
        {res.notes.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-mute">{res.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      </header>

      <section data-clarity-mask="true" className="panel space-y-4 p-5" aria-labelledby="dr-review">
        <p className="eyebrow">Free · Private AI review</p>
        <h2 className="text-xl font-bold" id="dr-review">Player suspicion scores</h2>
        <p className="text-sm text-mute">Each percentage is the share of firearm kills with at least one review signal. It measures unusual events, not the probability of cheating. Expand any player to see each kill.</p>
        <p className="hint">Times run from the round start marker. Sound events cannot confirm what was heard or said. Horizontal alignment does not establish visibility, vertical aim or human reaction time.</p>
        {res.players.map((p, i) => {
          const r = reviews[i];
          return <details key={i} className="rounded-xl border border-line bg-ink-2 p-3">
            <summary className="cursor-pointer">
              <span className="float-right ml-2 font-bold text-blue-2">{r?.percent == null ? "N/A" : r.percent + "%"}</span>
              <strong className="break-all">{p.name}</strong> · Team {p.team} {p.isYou && " · You"}
              <span className="mt-1 block text-sm text-mute">{r ? r.events.length + " / " + r.kills + " firearm kills · " : ""}
                {r?.baseline == null ? "Insufficient data for comparison" : r.flagged ? "Unusual pattern · Review suggested" : "No strong outlier"}</span>
            </summary>
            {!r ? <p className="hint mt-3">This replay cannot reliably attribute the kills to a single player.</p> : <>
              <p className="hint mt-3">{r.baseline !== null && "Peer median " + Math.round(r.baseline*100) + "%. "}
                {r.events.length > 0 && <>{r.supported} of {r.events.length} flagged kills had a possible team, contact, sound or spray explanation. </>}
                Aim samples available for {r.aimSamples} of {r.kills} firearm kills. {r.kills === 0 ? "No firearm kills to score." : !r.events.length && "No review signals in the available data."}</p>
              {!p.isYou && (r.percent ?? 0) > 50 && (p.slot !== undefined && p.reportable && !expired ?
                <ReportPlayer id={d.id} slot={p.slot} name={p.name} /> :
                <p className="hint">No report link available. Only identified Steam players in a newly processed demo can be linked, for 24 hours.</p>)}
              {r.events.map((k,j) => <article key={j} className="mt-3 border-t border-line pt-3 text-sm">
                <h3 className="font-bold">Round {k.round} · {killTime(k)} · Tick {k.tick} · {k.weapon} → {k.victim}{k.headshot && " · Headshot"}</h3>
                {killReasons(k,res.tickRate).map(reason => <p key={reason} className="my-2 text-mute">{reason}</p>)}
                <dl className="my-3 grid gap-2">{explainContext(k,res.tickRate).map(([label,line]) =>
                  <div key={label} className="grid gap-1 sm:grid-cols-[9rem_1fr]"><dt className="font-bold text-blue-2">{label}</dt><dd>{line}</dd></div>)}</dl>
                {k.turn4 === undefined && <p className="hint">Aim movement unavailable for this kill.</p>}
                <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => { setRound(k.round); document.getElementById("dr-kills")?.scrollIntoView(); }}>View round {k.round}</button>
              </article>)}
              {r.other.length > 0 && <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-blue-2">Other firearm kills ({r.other.length})</summary>
                {r.other.map((k,j) => <details className="mt-2 border-t border-line pt-2" key={j}>
                  <summary className="cursor-pointer">Round {k.round} · {killTime(k)} · Tick {k.tick} · {k.weapon} → {k.victim}</summary>
                  {explainContext(k,res.tickRate).map(([label,line]) => <p className="mt-1" key={label}><strong>{label}</strong> · {line}</p>)}
                </details>)}
              </details>}
            </>}
          </details>;
        })}
        <p className="hint">The nearest-neighbour model compares rates, headshots and repetition across rounds. It discounts events with possible information cues or a continuing spray when recommending review. The raw percentage still includes them. It needs at least six players with ten rounds and eight firearm kills each. Single events and small samples can mislead. Watch the replay before drawing conclusions. This cannot prove or rule out cheating.</p>
      </section>

      {me && (
        <section aria-labelledby="dr-you" className="panel p-5">
          <h2 id="dr-you" className="text-lg font-bold">Your match</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[["K / D / A", `${me.kills} / ${me.deaths} / ${me.assists}`], ["K/D", fmt(me.kd)], ["ADR", fmt(me.adr)], ["KAST", fmt(me.kast, "%")], ["HS%", fmt(me.hsPct, "%")], ["Opening duels", `${me.openingWins}–${me.openingLosses}`], ["Trades", `${me.tradeKills} made · ${me.tradedDeaths} for you`], ["Utility", `${util(me)} thrown · ${me.flashAssists} flash ast.`]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line p-3"><dt className="text-xs uppercase tracking-wider text-dim">{k}</dt><dd className="mt-1 font-bold text-silver">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4 rounded-xl border border-line p-4">
            {d.matchRecordId && d.matchRecordExists ? (
              <p className="text-sm text-mute">Saved to your <Link href="/match-review" className="text-blue-2 underline">After Match Review</Link> (source: demo). The coach can now use it.</p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div>
                  <label htmlFor="dr-mode" className="label">Add to After Match Review as</label>
                  <select id="dr-mode" className="select" value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => void createRecord()}>Create match record</button>
              </div>
            )}
          </div>
        </section>
      )}
      {!me && <p className="panel p-4 text-sm text-mute">Your Steam account is not in this demo, so no row is marked as you and it can&apos;t be added to your match records.</p>}

      <section aria-labelledby="dr-rounds" className="panel p-5">
        <h2 id="dr-rounds" className="text-lg font-bold">Round timeline</h2>
        <p className="hint">{youTeam ? "Green: your team won the round. Red: the opponents won." : "Blue: Team A won. Grey: Team B won."} Select a round to filter the kill list.</p>
        <ol className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
          {res.timeline.map((t) => (
            <li key={t.n}>
              <button type="button" onClick={() => setRound(round === t.n ? "all" : t.n)} aria-pressed={round === t.n}
                className={`flex h-11 w-full flex-col items-center justify-center rounded-lg border text-xs font-bold ${winClass(t.winner)} ${round === t.n ? "ring-2 ring-[#428DFF]" : ""}`}
                title={`Round ${t.n}: ${teamName(t.winner)} won${t.reason ? ` (${t.reason})` : ""}`}>
                <span>{t.n}</span>
                <span className="text-[10px] font-normal opacity-80">{t.bombDefused ? "DEF" : t.bombExploded ? "BOOM" : t.bombPlanted ? "PLANT" : t.winnerSide ?? ""}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <caption className="sr-only">Rounds</caption>
            <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="py-2">#</th><th>Winner</th><th>How</th><th>Bomb</th><th>Opening kill</th><th>Kills</th><th>Length</th></tr></thead>
            <tbody>
              {res.timeline.filter((t) => round === "all" || t.n === round).map((t) => (
                <tr key={t.n} className="border-t border-line align-top">
                  <td className="py-2 mono">{t.n}</td>
                  <td>{teamName(t.winner)}{t.winnerSide ? ` (${t.winnerSide})` : ""}</td>
                  <td>{t.reason ?? "—"}</td>
                  <td>{t.bombPlanted ? `Planted${t.bombPlanted.sec != null ? ` at ${t.bombPlanted.sec}s` : ""}${t.bombDefused ? ", defused" : t.bombExploded ? ", exploded" : ""}` : "—"}</td>
                  <td className="max-w-[14rem] break-words">{t.opening ? `${t.opening.killer ?? "?"} → ${t.opening.victim}` : "—"}</td>
                  <td className="mono">{youTeam ? `${t.kills[youTeam]}–${t.kills[youTeam === "A" ? "B" : "A"]}` : `${t.kills.A}–${t.kills.B}`}</td>
                  <td className="mono">{t.durationSec != null ? `${Math.round(t.durationSec)}s` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="dr-board" className="panel p-5">
        <h2 id="dr-board" className="text-lg font-bold">Scoreboard</h2>
        <p className="hint">ADR = damage to enemies (overkill not counted) per round. KAST = rounds with a kill, assist, survival or traded death. Trade = killing the enemy who killed a teammate within 5 seconds. Utility = grenades that detonated.</p>
        {teams.map((k) => (
          <div key={k} className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <caption className="py-1 text-left font-semibold text-silver">{teamName(k)} · {res.teams.find((t) => t.key === k)?.score ?? 0} rounds</caption>
              <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="py-2">Player</th><th>K</th><th>D</th><th>A</th><th>K/D</th><th>ADR</th><th>KAST</th><th>HS%</th><th>Opening</th><th>Trades</th><th>Flash ast.</th><th>Utility</th><th>Flashed</th><th>Util dmg</th></tr></thead>
              <tbody>
                {res.players.filter((p) => p.team === k).map((p) => (
                  <tr key={p.name} className={`border-t border-line ${p.isYou ? "bg-[rgba(66,141,255,.1)]" : ""}`}>
                    <td className="max-w-[12rem] truncate py-2 font-semibold">{p.name}{p.isYou && <span className="badge ml-2">You</span>}</td>
                    <td className="mono">{p.kills}</td><td className="mono">{p.deaths}</td><td className="mono">{p.assists}</td><td className="mono">{fmt(p.kd)}</td>
                    <td className="mono">{fmt(p.adr)}</td><td className="mono">{fmt(p.kast, "%")}</td><td className="mono">{fmt(p.hsPct, "%")}</td>
                    <td className="mono">{p.openingWins}–{p.openingLosses}</td><td className="mono">{p.tradeKills}</td><td className="mono">{p.flashAssists}</td>
                    <td className="mono" title={`flash ${p.utility.flash}, HE ${p.utility.he}, smoke ${p.utility.smoke}, molotov ${p.utility.molotov}`}>{util(p)}</td>
                    <td className="mono">{p.enemiesFlashed}</td><td className="mono">{p.utilityDamage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <section aria-labelledby="dr-kills" className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="dr-kills" className="text-lg font-bold">Kills {round === "all" ? "" : `· round ${round}`}</h2>
          {round !== "all" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRound("all")}>Show all rounds</button>}
        </div>
        <details className="mt-3" open={round !== "all"}>
          <summary className="cursor-pointer text-sm text-mute">{kills.length} kills</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Kill list</caption>
              <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="py-2">Rnd</th><th>Time</th><th>Killer</th><th>Victim</th><th>Weapon</th><th>Notes</th></tr></thead>
              <tbody>
                {kills.map((k, i) => (
                  <tr key={`${k.tick}-${i}`} className="border-t border-line">
                    <td className="py-1.5 mono">{k.round}</td>
                    <td className="mono">{k.sec != null ? `${Math.floor(k.sec / 60)}:${String(Math.floor(k.sec % 60)).padStart(2, "0")}` : "—"}</td>
                    <td className="max-w-[10rem] truncate">{k.attacker ?? "(world / self)"}</td>
                    <td className="max-w-[10rem] truncate">{k.victim}</td>
                    <td className="mono">{k.weapon}</td>
                    <td className="text-xs text-mute">{[k.headshot && "headshot", k.opening && "opening", k.trade && "trade", k.tradedDeath && "traded", k.wallbang && "wallbang", k.throughSmoke && "through smoke", k.noscope && "no-scope", k.flashAssist && "flash assist", k.teamKill && "team kill"].filter(Boolean).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <Link href="/match-review" className="btn btn-ghost btn-sm">Ask the AI coach about this match</Link>
        <button type="button" className="btn btn-danger btn-sm" onClick={() => void del()}>Delete this analysis</button>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      </section>
    </div>
  );
}
