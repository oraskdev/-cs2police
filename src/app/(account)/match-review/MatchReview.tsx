"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MAPS, MAP_LABEL, MISTAKES, MODES, type Aggregate, type Insight, type MatchStats } from "@/lib/match-review";

type Row = { id: string; playedAt: string; map: string; mode: string; source?: string; roundsWon: number; roundsLost: number; kills: number; deaths: number; assists: number; damage: number | null; kastRounds: number | null; headshots: number | null; mistakes: string[]; notes: string | null; stats: MatchStats };
type Data = { matches: Row[]; total: Aggregate; byMap: { map: string; stats: Aggregate }[]; insights: Insight[] };
type Coach = { status: { available: boolean; reason?: string; usedToday: number; limitToday: number }; history: { id: string; question: string; answer: string; createdAt: string; cached: boolean }[]; data?: { matches: number; demos: number; training: number } };
type Kind = "question" | "weekly_review" | "training_plan" | "performance_review" | "map_plan";

/** History label for the fixed request kinds (free questions are shown as typed). */
function askedLabel(q: string): string {
  if (q === "weekly_review") return "Weekly progress review";
  if (q === "training_plan") return "Personal 7-day practice routine";
  if (q === "performance_review") return "Performance review";
  if (q.startsWith("map_plan:")) return `Map plan: ${mapName(q.slice(9))}`;
  return q;
}

const mapName = (m: string) => MAP_LABEL[m as keyof typeof MAP_LABEL] ?? m;
const fmt = (v: number | null | undefined, suffix = "") => (v == null ? "—" : `${v}${suffix}`);
const today = () => new Date().toISOString().slice(0, 10);

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error ?? `Request failed (${res.status})`);
  return j as T;
}

/** Turns allow-listed /paths in coach answers into links; everything else stays plain text. */
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\/[a-z0-9-]+(?:\/[a-z0-9-]+)*)/g);
  return <p className="whitespace-pre-wrap text-sm leading-relaxed text-silver">{parts.map((p, i) => (/^\/[a-z0-9-]+/.test(p) ? <Link key={i} href={p} className="text-blue-2 underline">{p}</Link> : p))}</p>;
}

export function MatchReview() {
  const [data, setData] = useState<Data | null>(null);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ playedAt: today(), map: "mirage", mode: "premier", roundsWon: "", roundsLost: "", kills: "", deaths: "", assists: "", damage: "", kastRounds: "", headshots: "", notes: "" });
  const [tags, setTags] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState(false);
  const [coachErr, setCoachErr] = useState<string | null>(null);
  const [planMap, setPlanMap] = useState<string>("mirage");

  const load = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([api<Data>("/api/me/matches"), api<Coach>("/api/coach")]);
      setData(d); setCoach(c);
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  async function add(e: FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      await api("/api/me/matches", { method: "POST", body: JSON.stringify({
        playedAt: new Date(f.playedAt + "T12:00:00Z").toISOString(), map: f.map, mode: f.mode,
        roundsWon: num(f.roundsWon) ?? 0, roundsLost: num(f.roundsLost) ?? 0, kills: num(f.kills) ?? 0, deaths: num(f.deaths) ?? 0, assists: num(f.assists) ?? 0,
        damage: num(f.damage), kastRounds: num(f.kastRounds), headshots: num(f.headshots), mistakes: tags, notes: f.notes || null,
      }) });
      setF((x) => ({ ...x, roundsWon: "", roundsLost: "", kills: "", deaths: "", assists: "", damage: "", kastRounds: "", headshots: "", notes: "" })); setTags([]);
      await load();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Delete this match?")) return;
    try { await api(`/api/me/matches/${id}`, { method: "DELETE" }); await load(); } catch (e) { setErr((e as Error).message); }
  }
  async function clearAll() {
    if (!confirm("Delete ALL your recorded matches? This cannot be undone.")) return;
    try { await api("/api/me/matches", { method: "DELETE" }); await load(); } catch (e) { setErr((e as Error).message); }
  }
  async function ask(kind: Kind) {
    setCoachErr(null); setAsking(true);
    try { await api("/api/coach", { method: "POST", body: JSON.stringify({ kind, question: kind === "question" ? q : "", ...(kind === "map_plan" ? { map: planMap } : {}) }) }); if (kind === "question") setQ(""); await load(); }
    catch (e) { setCoachErr((e as Error).message); } finally { setAsking(false); }
  }
  async function clearCoach() {
    if (!confirm("Delete your whole coach history?")) return;
    try { await api("/api/coach", { method: "DELETE" }); await load(); } catch (e) { setCoachErr((e as Error).message); }
  }

  const field = (k: keyof typeof f, label: string, opts: { hint?: string; max?: number } = {}) => (
    <div>
      <label htmlFor={`mr-${k}`} className="label">{label}</label>
      <input id={`mr-${k}`} className="input" inputMode="numeric" type="number" min={0} max={opts.max} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      {opts.hint && <p className="hint">{opts.hint}</p>}
    </div>
  );
  const t = data?.total;

  return (
    <div className="mt-6 space-y-8">
      {err && <p role="alert" className="rounded-xl border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] p-3 text-sm text-[#ffd4d4]">{err}</p>}

      <section aria-labelledby="mr-overview" className="panel p-5">
        <h2 id="mr-overview" className="text-lg font-bold">Overview</h2>
        {!data ? <p className="mt-3 text-sm text-mute">Loading…</p> : !t || t.matches === 0 ? <p className="mt-3 text-sm text-mute">No matches yet. Add your first match below.</p> : (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[["Matches", `${t.matches}`], ["Win rate", fmt(t.winRate, "%")], ["K/D", fmt(t.kd)], ["ADR", fmt(t.adr)], ["KAST", fmt(t.kast, "%")], ["HS%", fmt(t.hsPct, "%")]].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-line p-3"><dt className="text-xs uppercase tracking-wider text-dim">{k}</dt><dd className="mt-1 text-xl font-bold text-silver">{v}</dd></div>
              ))}
            </dl>
            <p className="hint mt-3">From your own entries. ADR covers {t.adrMatches} and KAST {t.kastMatches} of {t.matches} matches (only those where you entered them). Not verified by Valve or any match service.</p>
            {data.byMap.length > 0 && (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <caption className="sr-only">Results by map</caption>
                  <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="py-2">Map</th><th>Matches</th><th>Win rate</th><th>K/D</th><th>ADR</th><th>KAST</th></tr></thead>
                  <tbody>{data.byMap.map(({ map, stats }) => <tr key={map} className="border-t border-line"><td className="py-2 font-semibold">{mapName(map)}</td><td>{stats.matches}</td><td>{fmt(stats.winRate, "%")}</td><td>{fmt(stats.kd)}</td><td>{fmt(stats.adr)}</td><td>{fmt(stats.kast, "%")}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="mr-demos" className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="mr-demos" className="text-lg font-bold">Demo analysis</h2>
          <p className="mt-1 text-sm text-mute">Upload your own CS2 demo for a round timeline, kills, damage, utility, opening duels and trades, then add your line here with one click.</p>
        </div>
        <Link href="/match-review/demos" className="btn btn-primary shrink-0">Analyse a demo</Link>
      </section>

      {data && data.insights.length > 0 && (
        <section aria-labelledby="mr-insights" className="panel p-5">
          <h2 id="mr-insights" className="text-lg font-bold">Recurring issues &amp; what to practise</h2>
          <p className="hint">Rule-based, from your tags and numbers. The evidence line shows exactly why each item appears.</p>
          <ul className="mt-4 space-y-3">
            {data.insights.map((i) => (
              <li key={i.key} className="rounded-xl border border-line p-4">
                <p className="font-semibold text-silver">{i.title}</p>
                <p className="mt-1 text-sm text-mute">{i.detail}</p>
                <p className="mono mt-1 text-xs text-dim">{i.evidence}</p>
                {i.practice.length > 0 && <p className="mt-2 flex flex-wrap gap-2">{i.practice.map((p) => <Link key={p.href} href={p.href} className="btn btn-ghost btn-sm">{p.label}</Link>)}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="mr-add" className="panel p-5">
        <h2 id="mr-add" className="text-lg font-bold">Record a match</h2>
        <p className="hint">Copy the numbers from the in-game scoreboard. ADR and KAST are optional; leave them empty if you don't have them.</p>
        <form onSubmit={add} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label htmlFor="mr-date" className="label">Date</label><input id="mr-date" type="date" className="input" value={f.playedAt} max={today()} onChange={(e) => setF({ ...f, playedAt: e.target.value })} required /></div>
            <div><label htmlFor="mr-map" className="label">Map</label><select id="mr-map" className="select" value={f.map} onChange={(e) => setF({ ...f, map: e.target.value })}>{MAPS.map((m) => <option key={m} value={m}>{mapName(m)}</option>)}</select></div>
            <div><label htmlFor="mr-mode" className="label">Mode</label><select id="mr-mode" className="select" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{MODES.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {field("roundsWon", "Rounds won", { max: 30 })}{field("roundsLost", "Rounds lost", { max: 30 })}{field("kills", "Kills")}{field("deaths", "Deaths")}{field("assists", "Assists")}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {field("damage", "Total damage", { hint: "For ADR. Optional." })}{field("kastRounds", "KAST rounds", { hint: "Rounds with a kill, assist, survival or trade. Optional." })}{field("headshots", "Headshot kills", { hint: "Optional." })}
          </div>
          <fieldset>
            <legend className="label">What went wrong? (optional, your own judgement)</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(MISTAKES).map(([k, label]) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm hover:border-line-2">
                  <input type="checkbox" checked={tags.includes(k)} onChange={(e) => setTags(e.target.checked ? [...tags, k] : tags.filter((x) => x !== k))} />{label}
                </label>
              ))}
            </div>
          </fieldset>
          <div><label htmlFor="mr-notes" className="label">Notes (private, never sent to the AI)</label><textarea id="mr-notes" className="textarea" rows={2} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save match"}</button>
        </form>
      </section>

      <section aria-labelledby="mr-coach" className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="mr-coach" className="text-lg font-bold">AI Coach</h2>
          {coach && <span className="badge">{coach.status.usedToday}/{coach.status.limitToday} today</span>}
        </div>
        {coach?.data && (
          <p className="mt-2 text-sm text-mute">
            Based on: <strong className="text-silver">{coach.data.matches}</strong> recorded matches, <strong className="text-silver">{coach.data.demos}</strong> analysed demos, <strong className="text-silver">{coach.data.training}</strong> training results (90 days), and your Leetify profile if it is public.
            {coach.data.demos === 0 && " Without demos the coach only has your typed match numbers, and it says so."}
          </p>
        )}
        <details className="mt-2 text-sm text-mute">
          <summary className="cursor-pointer font-semibold text-silver">What the coach receives (privacy)</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Only totals and averages: match counts, K/D, ADR, KAST and win rates (overall, by map, trends), your issue tags, your own stats from analysed demos (duels, trades, utility), training personal bests and streaks, and, when your Leetify profile is public, Leetify&apos;s aggregate ratings.</li>
            <li>Never: your Steam ID, account or in-game name, other players&apos; names, email, dates, file names or your notes. Requests go to Anthropic (or OpenAI as a fallback).</li>
            <li>It has not watched your games. Demo figures come from the demo file, not video. Answers are AI-generated advice and can be wrong.</li>
            <li>Questions and answers are stored in your account until you delete them (button below), and are part of your data export.</li>
            <li>Leetify figures: Data Provided by Leetify.</li>
          </ul>
        </details>
        {coach && !coach.status.available && <p className="mt-3 rounded-lg border border-line p-3 text-sm text-mute">{coach.status.reason}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" disabled={asking || !coach?.status.available} onClick={() => void ask("performance_review")}>Performance review</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={asking || !coach?.status.available} onClick={() => void ask("weekly_review")}>Weekly progress review</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={asking || !coach?.status.available} onClick={() => void ask("training_plan")}>Personal 7-day practice routine</button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label htmlFor="mr-planmap" className="sr-only">Map for a map plan</label>
          <select id="mr-planmap" className="select w-auto" value={planMap} onChange={(e) => setPlanMap(e.target.value)}>{MAPS.filter((m) => m !== "other").map((m) => <option key={m} value={m}>{mapName(m)}</option>)}</select>
          <button type="button" className="btn btn-ghost btn-sm" disabled={asking || !coach?.status.available} onClick={() => void ask("map_plan")}>Map improvement plan</button>
        </div>
        <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void ask("question"); }}>
          <label htmlFor="mr-q" className="sr-only">Ask the coach</label>
          <input id="mr-q" className="input flex-1" value={q} maxLength={800} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Why do I lose so many rounds on Nuke? Or: how do I fix stutter?" />
          <button className="btn btn-primary" type="submit" disabled={asking || q.trim().length < 5 || !coach?.status.available}>{asking ? "Thinking…" : "Ask"}</button>
        </form>
        {coachErr && <p role="alert" className="mt-2 text-sm text-danger">{coachErr}</p>}
        {coach && coach.history.length > 0 && (
          <>
            <ul className="mt-5 space-y-4">
              {coach.history.map((h) => (
                <li key={h.id} className="rounded-xl border border-line p-4">
                  <p className="text-xs text-dim">{new Date(h.createdAt).toLocaleString()} {h.cached && "· from cache"}</p>
                  <p className="mt-1 font-semibold text-silver">{askedLabel(h.question)}</p>
                  <div className="mt-2"><AnswerText text={h.answer} /></div>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-danger btn-sm mt-4" onClick={() => void clearCoach()}>Delete coach history</button>
          </>
        )}
      </section>

      {data && data.matches.length > 0 && (
        <section aria-labelledby="mr-list" className="panel p-5">
          <h2 id="mr-list" className="text-lg font-bold">Your matches</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="py-2">Date</th><th>Map</th><th>Score</th><th>K-D-A</th><th>K/D</th><th>ADR</th><th>KAST</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {data.matches.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="py-2">{m.playedAt.slice(0, 10)}</td>
                    <td>{mapName(m.map)}{m.source === "demo" && <span className="badge ml-2" title="Imported from your demo analysis">demo</span>}</td>
                    <td><span className={m.stats.result === "win" ? "text-[#bbf7d0]" : m.stats.result === "loss" ? "text-[#ffd4d4]" : ""}>{m.roundsWon}:{m.roundsLost}</span></td>
                    <td>{m.kills}-{m.deaths}-{m.assists}</td>
                    <td>{m.stats.kd ?? (m.deaths === 0 ? "no deaths" : "—")}</td>
                    <td>{fmt(m.stats.adr)}</td>
                    <td>{fmt(m.stats.kast, "%")}</td>
                    <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(m.id)} aria-label={`Delete match on ${mapName(m.map)} ${m.playedAt.slice(0, 10)}`}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn btn-danger btn-sm mt-4" onClick={() => void clearAll()}>Delete all matches</button>
        </section>
      )}
    </div>
  );
}
