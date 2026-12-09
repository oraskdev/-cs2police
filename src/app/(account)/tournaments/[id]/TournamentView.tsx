"use client";

import { useState, type FormEvent } from "react";
import { api, fmtDateTime } from "@/components/community/api";
import { ReportButton } from "@/components/community/ReportButton";
import type { getTournament } from "@/lib/tournaments/service";

type Data = Awaited<ReturnType<typeof getTournament>>;
type Match = Data["matches"][number];

const STATUS_LABEL: Record<string, string> = { DRAFT: "Registration open", IN_PROGRESS: "In progress", COMPLETED: "Completed", CANCELLED: "Cancelled" };
const BRACKET_LABEL: Record<string, string> = { W: "Winners bracket", L: "Losers bracket", GF: "Grand final", RR: "Round robin" };

function roundTitle(m: { bracket: string; round: number }, maxW: number) {
  if (m.bracket === "GF") return m.round === 1 ? "Grand final" : "Grand final reset";
  if (m.bracket === "W") return m.round === maxW ? (maxW === 1 ? "Final" : "Winners final") : m.round === maxW - 1 && maxW > 2 ? "Semi-finals" : `Round ${m.round}`;
  if (m.bracket === "L") return `Losers round ${m.round}`;
  return `Round ${m.round}`;
}

export function TournamentView({ id, initial, invite, signedIn, myTeams }: { id: string; initial: Data | null; invite: { token: string; name: string } | null; signedIn: boolean; myTeams: { id: string; name: string }[] }) {
  const [d, setD] = useState<Data | null>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const base = `/api/tournaments/${id}`;

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { const r = await fn(); setD(await api<Data>(base).catch(() => d)); if (ok) setMsg(ok); return r ?? true; }
    catch (e) { setErr((e as Error).message); return null; } finally { setBusy(false); }
  }
  const post = (path: string, body: unknown) => api<Record<string, unknown>>(`${base}${path}`, { method: "POST", body: JSON.stringify(body) });
  const entries = (body: unknown, ok?: string) => run(() => post("/entries", body), ok);

  const Feedback = (
    <div aria-live="polite" className="mt-3">
      {err && <p role="alert" className="rounded-lg border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] p-3 text-sm text-[#ffd4d4]">{err}</p>}
      {msg && <p className="rounded-lg border border-[#1f6b3d] bg-[rgba(74,222,128,.08)] p-3 text-sm text-[#bbf7d0]">{msg}</p>}
    </div>
  );

  const registerBox = (token?: string) => (
    !signedIn ? <p className="text-sm text-mute"><a className="text-blue-2 underline" href={`/signin?next=${encodeURIComponent(`/tournaments/${id}${token ? `?invite=${token}` : ""}`)}`}>Sign in with Steam</a> to register.</p> : (
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const teamId = String(f.get("team") ?? ""); void run(() => post("/register", { ...(token ? { token } : {}), ...(teamId ? { teamId } : {}) }), "Registered.").then((r) => { if (r && !d) window.location.href = `/tournaments/${id}`; }); }}>
        <div><label className="label" htmlFor="reg-as">Register</label><select id="reg-as" name="team" className="select"><option value="">Myself as a player</option>{myTeams.map((t) => <option key={t.id} value={t.id}>Team: {t.name}</option>)}</select></div>
        <button className="btn btn-primary" disabled={busy}>Register</button>
      </form>
    )
  );

  if (!d) {
    return (
      <div className="panel mt-3 max-w-xl p-5">
        <h1 className="text-2xl font-bold">You are invited to {invite?.name}</h1>
        <p className="mt-2 text-sm text-mute">Register yourself, or a team you own or captain. Your Steam name (or team name) will be visible to everyone who can open this tournament.</p>
        <div className="mt-4">{invite && registerBox(invite.token)}</div>
        {Feedback}
      </div>
    );
  }

  const t = d.tournament;
  const boss = d.me.organizer || d.me.staff;
  const draft = t.status === "DRAFT";
  const active = d.entries.filter((e) => e.status === "CONFIRMED");
  const maxW = Math.max(0, ...d.matches.filter((m) => m.bracket === "W").map((m) => m.round));
  const groups = ["W", "L", "GF", "RR"].map((b) => ({ b, rounds: [...new Set(d.matches.filter((m) => m.bracket === b).map((m) => m.round))].sort((x, y) => x - y) })).filter((g) => g.rounds.length);
  const visibleMatch = (m: Match) => m.state !== "dead" && !(m.bracket === "GF" && m.round === 2 && m.state === "pending" && t.status === "COMPLETED");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="mt-1 break-words text-2xl font-bold md:text-3xl">{t.name}</h1>
          <p className="mt-2 flex flex-wrap gap-1.5 text-sm"><span className="badge badge-blue">{t.formatLabel}</span><span className="badge">{STATUS_LABEL[t.status] ?? t.status}</span><span className="badge">Best of {t.bestOf}</span><span className="badge">{active.length}/{t.maxEntries} entries</span>{t.startsAt && <span className="badge">Starts {fmtDateTime(t.startsAt)}</span>}</p>
          {t.hidden && <p className="mt-2 text-sm text-[#fde68a]">Moderators have hidden this tournament from the public.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {d.me.signedIn && <ReportButton kind="tournament" id={id} />}
        </div>
      </header>
      {t.description && <p className="max-w-3xl whitespace-pre-wrap break-words text-sm text-[#cdd8ea]">{t.description}</p>}
      {Feedback}
      {boss && d.disputes > 0 && <p role="status" className="rounded-lg border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]">{d.disputes} disputed score{d.disputes === 1 ? "" : "s"} need your decision. Open the match and set the correct result.</p>}
      {d.championId && <p className="panel p-4 text-lg font-bold">Winner: {d.entries.find((e) => e.id === d.championId)?.name ?? "—"}</p>}

      {d.me.invitedEntryId && draft && (
        <section className="panel p-4"><h2 className="font-bold">You are invited</h2>
          <div className="mt-2 flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => entries({ action: "respond", entryId: d.me.invitedEntryId, accept: true }, "You are registered.")}>Accept</button><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => entries({ action: "respond", entryId: d.me.invitedEntryId, accept: false }, "Invitation declined.")}>Decline</button></div></section>
      )}
      {draft && (invite || (t.visibility === "PUBLIC" && t.openRegistration)) && !d.entries.some((e) => e.mine) && !boss && (
        <section className="panel p-4"><h2 className="mb-2 font-bold">Register</h2>{registerBox(invite?.token)}</section>
      )}

      <section className="panel p-4" aria-labelledby="entries-h">
        <h2 id="entries-h" className="mb-2 text-lg font-bold">Entries</h2>
        {d.entries.length === 0 ? <p className="text-sm text-mute">No entries yet.</p> : (
          <ol className="grid gap-1.5">
            {d.entries.map((e, i) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                <span className="min-w-0 break-words"><span className="mono mr-2 text-dim">{e.seed ?? i + 1}</span><strong>{e.name}</strong> <span className="text-dim">{e.kind === "team" ? "team" : e.kind === "player" ? "player" : "named entry"}</span>{e.status === "INVITED" && <span className="badge badge-warn ml-2">invited</span>}{e.mine && <span className="badge badge-blue ml-2">yours</span>}</span>
                {draft && (boss || e.mine) && (
                  <span className="flex gap-1">
                    {boss && e.status === "CONFIRMED" && <>
                      <button className="btn btn-ghost btn-sm" aria-label={`Move ${e.name} up`} disabled={busy || i === 0} onClick={() => { const ids = active.map((x) => x.id); const k = ids.indexOf(e.id); if (k > 0) { [ids[k - 1], ids[k]] = [ids[k], ids[k - 1]]; void entries({ action: "seed", order: ids }); } }}>↑</button>
                      <button className="btn btn-ghost btn-sm" aria-label={`Move ${e.name} down`} disabled={busy} onClick={() => { const ids = active.map((x) => x.id); const k = ids.indexOf(e.id); if (k >= 0 && k < ids.length - 1) { [ids[k + 1], ids[k]] = [ids[k], ids[k + 1]]; void entries({ action: "seed", order: ids }); } }}>↓</button>
                    </>}
                    <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm(`Remove ${e.name}?`)) void entries({ action: "remove", entryId: e.id }, "Entry removed."); }}>Remove</button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        {draft && boss && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = String(new FormData(f).get("name")); void entries({ action: "add_named", name: n }, "Entry added.").then((r) => { if (r) f.reset(); }); }}>
              <label className="label" htmlFor="add-named">Add a named entry (no account needed; you report its scores)</label>
              <div className="flex gap-2"><input id="add-named" name="name" className="input" required minLength={2} maxLength={40} /><button className="btn btn-ghost btn-sm" disabled={busy}>Add</button></div>
            </form>
            <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const w = String(new FormData(f).get("who")); void entries({ action: "invite_user", who: w }, "Invitation sent.").then((r) => { if (r) f.reset(); }); }}>
              <label className="label" htmlFor="inv-user">Invite a registered player (SteamID64 or exact name)</label>
              <div className="flex gap-2"><input id="inv-user" name="who" className="input" required maxLength={64} /><button className="btn btn-ghost btn-sm" disabled={busy}>Invite</button></div>
            </form>
            {myTeams.length > 0 && (
              <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void entries({ action: "add_team", teamId: String(new FormData(e.currentTarget).get("team")) }, "Team added."); }}>
                <label className="label" htmlFor="add-team">Add one of your teams</label>
                <div className="flex gap-2"><select id="add-team" name="team" className="select">{myTeams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn btn-ghost btn-sm" disabled={busy}>Add</button></div>
              </form>
            )}
            <div className="grid gap-2">
              <span className="label">Invite link for teams and players</span>
              <div><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(() => post("/entries", { action: "invite_link", days: 7 }).then((r) => setLink(String(r.url))), "Invite link created (valid 7 days). Copy it now: it is shown only once.")}>Create invite link</button></div>
              {link && <p className="break-all rounded bg-ink p-2 text-sm"><span className="mono">{link}</span> <button type="button" className="text-blue-2 underline" onClick={() => void navigator.clipboard?.writeText(link)}>Copy</button></p>}
            </div>
          </div>
        )}
      </section>

      {boss && (
        <section className="panel p-4" aria-labelledby="org-h">
          <h2 id="org-h" className="mb-2 text-lg font-bold">Organizer</h2>
          <div className="flex flex-wrap gap-2">
            {draft && <button className="btn btn-primary btn-sm" disabled={busy || active.length < 2} onClick={() => { if (confirm("Start the tournament? Registration closes and the bracket is generated from the current seeding.")) void run(() => post("/start", {}), "Tournament started."); }}>Start tournament</button>}
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => api(base, { method: "PATCH", body: JSON.stringify({ visibility: t.visibility === "PUBLIC" ? "PRIVATE" : "PUBLIC" }) }), "Visibility changed.")}>{t.visibility === "PUBLIC" ? "Make private" : "Make public result page"}</button>
            {t.visibility === "PUBLIC" && draft && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => api(base, { method: "PATCH", body: JSON.stringify({ openRegistration: !t.openRegistration }) }), "Registration setting changed.")}>{t.openRegistration ? "Close open registration" : "Open registration to signed-in players"}</button>}
            {t.status !== "CANCELLED" && t.status !== "COMPLETED" && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Cancel this tournament?")) void run(() => api(base, { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) }), "Tournament cancelled."); }}>Cancel tournament</button>}
            <button className="btn btn-danger btn-sm" disabled={busy} onClick={async () => { if (confirm("Delete this tournament permanently?")) { try { await api(base, { method: "DELETE" }); window.location.href = "/tournaments"; } catch (e) { setErr((e as Error).message); } } }}>Delete</button>
          </div>
          <p className="hint">{t.visibility === "PUBLIC" ? "Public: anyone with the link can follow it. Search engines may index it only after it is completed." : "Private: only you, entered players and invited players can open it."}</p>
        </section>
      )}

      {d.standings.length > 0 && (
        <section className="panel p-4" aria-labelledby="st-h">
          <h2 id="st-h" className="mb-2 text-lg font-bold">Standings</h2>
          <div className="table-wrap"><table className="table text-sm"><caption className="sr-only">Round-robin standings: 3 points a win, 1 a draw; ties broken by map difference, round difference, then head-to-head</caption>
            <thead><tr><th scope="col">#</th><th scope="col">Entry</th><th scope="col">P</th><th scope="col">W</th><th scope="col">D</th><th scope="col">L</th><th scope="col">Maps ±</th><th scope="col">Rounds ±</th><th scope="col">Pts</th></tr></thead>
            <tbody>{d.standings.map((s) => <tr key={s.entryId}><td>{s.rank}</td><td className="font-semibold">{s.name}</td><td>{s.played}</td><td>{s.wins}</td><td>{s.draws}</td><td>{s.losses}</td><td>{s.mapDiff > 0 ? "+" : ""}{s.mapDiff}</td><td>{s.roundDiff > 0 ? "+" : ""}{s.roundDiff}</td><td className="font-bold">{s.points}</td></tr>)}</tbody></table></div>
          <p className="hint">3 points for a win, 1 for a draw. Ties: map difference, then round difference, then head-to-head.</p>
        </section>
      )}
      {d.placements.length > 0 && t.status === "COMPLETED" && (
        <section className="panel p-4" aria-labelledby="pl-h"><h2 id="pl-h" className="mb-2 text-lg font-bold">Final placings</h2>
          <ol className="grid gap-1 text-sm">{d.placements.map((p) => <li key={p.entryId}><span className="mono mr-2 text-dim">{p.place}.</span>{p.name}</li>)}</ol></section>
      )}

      {groups.map((g) => (
        <section key={g.b} className="panel p-4" aria-labelledby={`br-${g.b}`}>
          <h2 id={`br-${g.b}`} className="mb-3 text-lg font-bold">{BRACKET_LABEL[g.b]}</h2>
          <div className={g.b === "RR" ? "grid gap-4 md:grid-cols-2" : "-mx-1 flex gap-4 overflow-x-auto px-1 pb-2"}>
            {g.rounds.map((r) => {
              const ms = d.matches.filter((m) => m.bracket === g.b && m.round === r && visibleMatch(m));
              if (!ms.length) return null;
              return (
                <div key={r} className={g.b === "RR" ? "" : "grid w-64 shrink-0 content-around gap-3"}>
                  <h3 className="mb-1 text-xs font-bold uppercase tracking-widest text-dim">{roundTitle(ms[0], maxW)}</h3>
                  <ul className="grid gap-2">{ms.map((m) => <MatchCard key={m.id} m={m} bestOf={t.bestOf} rr={t.format === "ROUND_ROBIN"} boss={boss} open={open === m.id} toggle={() => setOpen(open === m.id ? null : m.id)} busy={busy} act={(body, ok) => run(() => post(`/matches/${m.id}`, body), ok)} />)}</ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function MatchCard({ m, bestOf, rr, boss, open, toggle, busy, act }: { m: Match; bestOf: number; rr: boolean; boss: boolean; open: boolean; toggle: () => void; busy: boolean; act: (body: unknown, ok?: string) => Promise<unknown> }) {
  const playable = m.state === "ready" || m.state === "done";
  const canAct = playable && (boss || !!m.mySide);
  const side = (s: Match["a"], won: boolean, score: number | null) => (
    <div className={`flex items-center justify-between gap-2 px-2 py-1.5 ${won ? "font-bold text-silver" : "text-mute"}`}>
      <span className="min-w-0 truncate" title={s.name}>{s.name}</span><span className="mono">{score ?? ""}</span>
    </div>
  );
  const status = m.state === "walkover" ? "bye" : m.state === "pending" ? "waiting" : m.status === "REPORTED" ? "awaiting confirmation" : m.status === "DISPUTED" ? "disputed" : m.status === "CONFIRMED" ? "confirmed" : "to play";
  const otherSideCanConfirm = m.status === "REPORTED" && ((m.mySide && m.mySide !== m.reportedSide) || boss);
  const submit = (e: FormEvent<HTMLFormElement>, action: "report" | "set") => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const n = (k: string) => (String(f.get(k) ?? "") === "" ? null : Number(f.get(k)));
    void act({ action, scoreA: n("sa") ?? 0, scoreB: n("sb") ?? 0, roundsA: n("ra"), roundsB: n("rb") }, action === "set" ? "Result set." : "Score reported. The other side must confirm it.");
  };
  return (
    <li className={`overflow-hidden rounded-lg border text-sm ${m.status === "DISPUTED" ? "border-[#7a5b10]" : m.mySide ? "border-blue" : "border-line"} bg-[#0c1524]`}>
      {side(m.a, m.winner === "A", m.scoreA)}
      <div className="border-t border-line" />
      {side(m.b, m.winner === "B", m.scoreB)}
      <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-1 text-xs text-dim">
        <span>{m.code} · {status}{m.roundsA !== null && m.roundsB !== null && m.state === "done" ? ` · rounds ${m.roundsA}–${m.roundsB}` : ""}</span>
        {canAct && <button className="text-blue-2 underline" onClick={toggle} aria-expanded={open}>{open ? "Close" : "Score"}</button>}
      </div>
      {open && canAct && (
        <div className="grid gap-2 border-t border-line p-2">
          {m.disputeNote && <p className="text-xs text-[#fde68a]">Dispute: {m.disputeNote}</p>}
          {otherSideCanConfirm && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => act({ action: "confirm" }, "Score confirmed.")}>Confirm {m.scoreA}–{m.scoreB}</button>}
          {m.status === "REPORTED" && m.mySide && m.mySide !== m.reportedSide && (
            <form className="grid gap-1" onSubmit={(e) => { e.preventDefault(); void act({ action: "dispute", note: String(new FormData(e.currentTarget).get("note")) }, "Dispute sent to the organizer."); }}>
              <label className="label !mb-0 text-xs" htmlFor={`dn-${m.id}`}>Dispute this score</label><input id={`dn-${m.id}`} name="note" className="input !min-h-9 text-sm" required minLength={5} maxLength={500} placeholder="What was the real score?" />
              <button className="btn btn-ghost btn-sm" disabled={busy}>Dispute</button>
            </form>
          )}
          {(m.status !== "CONFIRMED" || boss) && (
            <form className="grid gap-1" onSubmit={(e) => submit(e, boss && !m.mySide ? "set" : "report")}>
              <span className="text-xs text-dim">{boss && !m.mySide ? "Set the result (organizer)" : "Report the score"}: maps won{bestOf === 1 ? " (1–0 for the winner)" : ` (best of ${bestOf})`}, rounds optional{rr ? "; equal maps = draw" : ""}</span>
              <div className="grid grid-cols-2 gap-1">
                <label className="text-xs"><span className="sr-only">Maps won by </span>{m.a.name}<input name="sa" type="number" min={0} max={5} required className="input !min-h-9 text-sm" /></label>
                <label className="text-xs"><span className="sr-only">Maps won by </span>{m.b.name}<input name="sb" type="number" min={0} max={5} required className="input !min-h-9 text-sm" /></label>
                <label className="text-xs">Rounds<input name="ra" type="number" min={0} max={300} className="input !min-h-9 text-sm" /></label>
                <label className="text-xs">Rounds<input name="rb" type="number" min={0} max={300} className="input !min-h-9 text-sm" /></label>
              </div>
              <button className="btn btn-ghost btn-sm" disabled={busy}>{boss && !m.mySide ? "Set result" : "Report score"}</button>
            </form>
          )}
          {boss && m.status !== "OPEN" && <button className="text-left text-xs text-blue-2 underline" disabled={busy} onClick={() => act({ action: "reset" }, "Result cleared.")}>Clear result</button>}
        </div>
      )}
    </li>
  );
}
