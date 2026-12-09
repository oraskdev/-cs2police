"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { getMap } from "@/content/maps";
import { api, fmtDate, fmtDateTime } from "@/components/community/api";
import { NoteText } from "@/components/community/NoteText";
import { TacticalBoard } from "@/components/community/TacticalBoard";
import { ReportButton } from "@/components/community/ReportButton";
import type { getTeam } from "@/lib/community/teams";

type Data = Awaited<ReturnType<typeof getTeam>>;
type MapOpt = { slug: string; name: string };
type Stats = Data["stats"]["team"];

const RANK = { MEMBER: 1, CAPTAIN: 2, OWNER: 3 } as Record<string, number>;
const TZ = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

function Section({ id, title, lead, children, action }: { id: string; title: string; lead?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="panel p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div><h2 id={`${id}-h`} className="text-lg font-bold">{title}</h2>{lead && <p className="mt-0.5 text-sm text-mute">{lead}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

function StatBlock({ s, label }: { s: Stats; label: string }) {
  if (!s.played) return <p className="text-sm text-mute">No {label} yet.</p>;
  return (
    <div className="grid gap-2">
      <p className="text-sm text-silver"><strong>{s.wins}</strong> W · <strong>{s.losses}</strong> L · <strong>{s.draws}</strong> D over {s.played} match{s.played === 1 ? "" : "es"} · win rate {s.winRate}% · round difference {s.roundDiff > 0 ? "+" : ""}{s.roundDiff}</p>
      <div className="table-wrap"><table className="table text-sm"><caption className="sr-only">{label} by map</caption><thead><tr><th scope="col">Map</th><th scope="col">Played</th><th scope="col">W</th><th scope="col">L</th><th scope="col">D</th></tr></thead>
        <tbody>{s.perMap.map((m) => <tr key={m.map}><td>{getMap(m.map)?.name ?? m.map}</td><td>{m.played}</td><td>{m.wins}</td><td>{m.losses}</td><td>{m.draws}</td></tr>)}</tbody></table></div>
    </div>
  );
}

export function TeamWorkspace({ initial, maps, myConfigs, myMatches }: { initial: Data; maps: MapOpt[]; myConfigs: { id: string; name: string; tool: string }[]; myMatches: { id: string; playedAt: string; map: string; roundsWon: number; roundsLost: number }[] }) {
  const router = useRouter();
  const [d, setD] = useState<Data>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [board, setBoard] = useState<{ id: string; name: string; map: string; data: { markers: { n: number; x: number; y: number; side: "T" | "CT" | "UTIL" }[]; texts: { x: number; y: number; text: string }[] } } | null>(null);
  const [cfgView, setCfgView] = useState<{ id: string; name: string; text: string; compat: { cheats: unknown[]; unknown: string[] } | null } | null>(null);
  const [editNote, setEditNote] = useState<{ id: string | null; title: string; body: string } | null>(null);
  const t = d.team.id;
  const role = d.me.role;
  const captain = RANK[role] >= RANK.CAPTAIN, owner = role === "OWNER";
  const base = `/api/teams/${t}`;

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { const r = await fn(); setD(await api<Data>(base)); if (ok) setMsg(ok); return r; }
    catch (e) { setErr((e as Error).message); return null; } finally { setBusy(false); }
  }
  const post = (path: string, body: unknown) => api<Record<string, unknown>>(`${base}${path}`, { method: "POST", body: JSON.stringify(body) });
  const del = (path: string) => api(`${base}${path}`, { method: "DELETE" });
  const members = (body: unknown, ok?: string) => run(() => post("/members", body), ok);
  const form = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); return { get: (k: string) => String(f.get(k) ?? ""), all: (k: string) => f.getAll(k).map(String), el: e.currentTarget }; };

  async function openBoard(id: string) {
    setErr(null);
    try { const r = await api<{ item: NonNullable<typeof board> }>(`${base}/boards/${id}`); setBoard(r.item); } catch (e) { setErr((e as Error).message); }
  }
  async function openConfig(id: string) {
    setErr(null);
    try { const r = await api<{ item: NonNullable<typeof cfgView> }>(`${base}/configs/${id}`); setCfgView(r.item); } catch (e) { setErr((e as Error).message); }
  }

  const upcoming = d.events.filter((e) => new Date(e.startsAt).getTime() + e.durationMin * 60_000 >= Date.now());
  const past = d.events.filter((e) => !upcoming.includes(e));
  const linkedIds = new Set(d.linkedMatches.map((m) => m.recordId));
  const taggable = myMatches.filter((m) => !linkedIds.has(m.id));
  const mapName = (s: string) => maps.find((m) => m.slug === s)?.name ?? s;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="mt-1 break-words text-2xl font-bold md:text-3xl">{d.team.name}{d.team.tag && <span className="ml-2 text-mute">[{d.team.tag}]</span>}</h1>
          <p className="mt-1 text-sm text-mute"><span className="badge badge-blue">{role.toLowerCase()}</span> · {d.members.length} member{d.members.length === 1 ? "" : "s"} · only members can open this page</p>
          {d.team.hidden && <p className="mt-2 text-sm text-[#fde68a]">Staff have restricted this team{d.team.hiddenReason ? `: ${d.team.hiddenReason}` : "."}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <ReportButton kind="team" id={t} label="Report team content" />
          {owner ? <button className="btn btn-danger btn-sm" disabled={busy} onClick={async () => { if (confirm("Delete this team and everything in it? This cannot be undone.")) { try { await api(base, { method: "DELETE" }); router.push("/teams?tab=teams"); } catch (e) { setErr((e as Error).message); } } }}>Delete team</button>
            : <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { if (confirm("Leave this team?")) { try { await post("/members", { action: "leave" }); router.push("/teams?tab=teams"); } catch (e) { setErr((e as Error).message); } } }}>Leave team</button>}
        </div>
      </header>
      <div aria-live="polite">
        {err && <p role="alert" className="rounded-lg border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] p-3 text-sm text-[#ffd4d4]">{err}</p>}
        {msg && <p className="rounded-lg border border-[#1f6b3d] bg-[rgba(74,222,128,.08)] p-3 text-sm text-[#bbf7d0]">{msg}</p>}
      </div>
      <nav aria-label="Workspace sections" className="flex flex-wrap gap-2 text-sm">
        {[["schedule", "Schedule"], ["notes", "Strategy notes"], ["boards", "Tactical boards"], ["stats", "Statistics"], ["configs", "Shared configs"], ["members", "Members"]].map(([id, l]) => <a key={id} href={`#${id}`} className="btn btn-ghost btn-sm">{l}</a>)}
      </nav>

      <Section id="schedule" title="Training & match schedule" lead={`Times are shown in your time zone (${TZ()}); each event also shows the zone it was planned in.`}>
        {upcoming.length === 0 ? <p className="text-sm text-mute">Nothing scheduled.</p> : (
          <ul className="grid gap-2">{upcoming.map((e) => (
            <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line p-3">
              <div className="min-w-0"><p className="font-semibold"><span className={`badge ${e.kind === "MATCH" ? "badge-warn" : "badge-blue"} mr-2`}>{e.kind === "MATCH" ? "Match" : "Training"}</span>{e.title}{e.opponent && <span className="text-mute"> vs {e.opponent}</span>}</p>
                <p className="text-sm text-mute">{fmtDateTime(e.startsAt)} · {e.durationMin} min{e.timezone !== TZ() && <> · planned as {fmtDateTime(e.startsAt, e.timezone)} ({e.timezone})</>}</p>
                {e.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#cdd8ea]">{e.notes}</p>}</div>
              {captain && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => del(`/events/${e.id}`))}>Remove</button>}
            </li>))}</ul>
        )}
        {past.length > 0 && <details className="mt-3 text-sm"><summary className="cursor-pointer text-mute">Past 30 days ({past.length})</summary><ul className="mt-2 grid gap-1">{past.map((e) => <li key={e.id} className="text-mute">{fmtDateTime(e.startsAt)} · {e.title}</li>)}</ul></details>}
        {captain && (
          <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { const f = form(e); void run(() => post("/events", { kind: f.get("kind"), title: f.get("title"), date: f.get("date"), time: f.get("time"), timezone: f.get("timezone"), durationMin: Number(f.get("duration")), opponent: f.get("opponent") || null, notes: f.get("notes") || null }), "Event added.").then((r) => { if (r) f.el.reset(); }); }}>
            <div><label className="label" htmlFor="ev-kind">Type</label><select id="ev-kind" name="kind" className="select"><option value="TRAINING">Training</option><option value="MATCH">Match</option></select></div>
            <div><label className="label" htmlFor="ev-title">Title</label><input id="ev-title" name="title" className="input" required maxLength={80} /></div>
            <div><label className="label" htmlFor="ev-date">Date</label><input id="ev-date" name="date" type="date" className="input" required /></div>
            <div><label className="label" htmlFor="ev-time">Start time</label><input id="ev-time" name="time" type="time" className="input" required /></div>
            <div><label className="label" htmlFor="ev-tz">Time zone</label><input id="ev-tz" name="timezone" className="input" defaultValue={TZ()} required maxLength={64} /></div>
            <div><label className="label" htmlFor="ev-dur">Duration (minutes)</label><input id="ev-dur" name="duration" type="number" min={15} max={720} defaultValue={60} className="input" /></div>
            <div><label className="label" htmlFor="ev-opp">Opponent (matches)</label><input id="ev-opp" name="opponent" className="input" maxLength={60} /></div>
            <div><label className="label" htmlFor="ev-notes">Notes</label><input id="ev-notes" name="notes" className="input" maxLength={500} /></div>
            <div className="sm:col-span-2 lg:col-span-4"><button className="btn btn-primary btn-sm" disabled={busy}>Add to schedule</button></div>
          </form>
        )}
      </Section>

      <Section id="notes" title="Strategy notes" lead="Private to the team. Plain text with simple formatting: # heading, - bullet, 1. step, **bold**, `code`."
        action={<button className="btn btn-ghost btn-sm" onClick={() => setEditNote({ id: null, title: "", body: "" })}>New note</button>}>
        {editNote && (
          <form className="mb-4 grid gap-2" onSubmit={(e) => { e.preventDefault(); const body = JSON.stringify({ title: editNote.title, body: editNote.body }); void run(() => (editNote.id ? api(`${base}/notes/${editNote.id}`, { method: "PATCH", body }) : api(`${base}/notes`, { method: "POST", body })), "Note saved.").then((r) => { if (r) setEditNote(null); }); }}>
            <label className="label" htmlFor="note-title">Title</label>
            <input id="note-title" className="input" required maxLength={100} value={editNote.title} onChange={(e) => setEditNote({ ...editNote, title: e.target.value })} />
            <label className="label" htmlFor="note-body">Note</label>
            <textarea id="note-body" className="textarea min-h-40" maxLength={8000} value={editNote.body} onChange={(e) => setEditNote({ ...editNote, body: e.target.value })} />
            <div className="flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy}>Save note</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditNote(null)}>Cancel</button></div>
          </form>
        )}
        {d.notes.length === 0 ? <p className="text-sm text-mute">No notes yet.</p> : (
          <ul className="grid gap-3">{d.notes.map((n) => (
            <li key={n.id} className="rounded-lg border border-line p-3">
              <div className="mb-2 flex flex-wrap items-start justify-between gap-2"><h3 className="break-words font-semibold">{n.title}</h3>
                <div className="flex gap-2">{(n.mine || captain) && <><button className="btn btn-ghost btn-sm" onClick={() => setEditNote({ id: n.id, title: n.title, body: n.body })}>Edit</button><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Delete this note?")) void run(() => del(`/notes/${n.id}`)); }}>Delete</button></>}</div></div>
              <NoteText text={n.body} />
              <p className="hint">{n.author} · updated {fmtDateTime(n.updatedAt)}</p>
            </li>))}</ul>
        )}
      </Section>

      <Section id="boards" title="Tactical boards" lead="Plan executes and setups on our schematic of each map with numbered markers and labels.">
        <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { const f = form(e); void run(() => post("/boards", { name: f.get("name"), map: f.get("map") }), "Board created.").then((r) => { if (r) { f.el.reset(); void openBoard(String((r as { id: string }).id)); } }); }}>
          <div><label className="label" htmlFor="b-name">Board name</label><input id="b-name" name="name" className="input" required maxLength={60} placeholder="B split" /></div>
          <div><label className="label" htmlFor="b-map">Map</label><select id="b-map" name="map" className="select" defaultValue={d.team.favoriteMaps[0] ?? "mirage"}>{maps.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select></div>
          <button className="btn btn-ghost btn-sm" disabled={busy}>Create board</button>
        </form>
        {d.boards.length > 0 && <ul className="mb-3 flex flex-wrap gap-2">{d.boards.map((b) => (
          <li key={b.id} className="flex items-center gap-1"><button className={`btn btn-sm ${board?.id === b.id ? "btn-primary" : "btn-ghost"}`} onClick={() => openBoard(b.id)}>{b.name} · {mapName(b.map)}</button>
            {captain && <button className="btn btn-ghost btn-sm" aria-label={`Delete board ${b.name}`} disabled={busy} onClick={() => { if (confirm("Delete this board?")) void run(() => del(`/boards/${b.id}`)).then(() => { if (board?.id === b.id) setBoard(null); }); }}>×</button>}</li>))}</ul>}
        {board && getMap(board.map) && <TacticalBoard key={board.id} teamId={t} boardId={board.id} name={board.name} map={getMap(board.map)!} initial={board.data} />}
      </Section>

      <Section id="stats" title="Team statistics" lead="Two separate sources, never mixed: results entered by the team's captains, and matches members recorded themselves in Match Review and tagged to the team. Neither is verified by Valve or FACEIT.">
        <div className="grid gap-5 lg:grid-cols-2">
          <div><h3 className="mb-2 font-semibold">Team results <span className="badge">entered by team</span></h3><StatBlock s={d.stats.team} label="team results" />
            {d.matches.length > 0 && <ul className="mt-3 grid gap-1 text-sm">{d.matches.slice(0, 15).map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2"><span>{fmtDate(m.playedAt)} · {mapName(m.map)} vs {m.opponent} · <strong>{m.roundsWon}–{m.roundsLost}</strong> <span className="text-dim">({m.enteredBy})</span></span>{captain && <button className="text-blue-2 underline" onClick={() => run(() => del(`/matches/${m.id}`))}>Remove</button>}</li>)}</ul>}
            {captain && (
              <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { const f = form(e); void run(() => post("/matches", { type: "team", playedAt: f.get("date"), map: f.get("map"), opponent: f.get("opp"), roundsWon: Number(f.get("won")), roundsLost: Number(f.get("lost")), notes: f.get("notes") || null }), "Result added.").then((r) => { if (r) f.el.reset(); }); }}>
                <div><label className="label" htmlFor="tm-date">Date</label><input id="tm-date" name="date" type="date" className="input" required /></div>
                <div><label className="label" htmlFor="tm-map">Map</label><select id="tm-map" name="map" className="select">{maps.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select></div>
                <div><label className="label" htmlFor="tm-opp">Opponent</label><input id="tm-opp" name="opp" className="input" required maxLength={60} /></div>
                <div className="grid grid-cols-2 gap-2"><div><label className="label" htmlFor="tm-won">Rounds won</label><input id="tm-won" name="won" type="number" min={0} max={60} className="input" required /></div><div><label className="label" htmlFor="tm-lost">Rounds lost</label><input id="tm-lost" name="lost" type="number" min={0} max={60} className="input" required /></div></div>
                <div className="sm:col-span-2"><label className="label" htmlFor="tm-notes">Notes</label><input id="tm-notes" name="notes" className="input" maxLength={500} /></div>
                <div><button className="btn btn-ghost btn-sm" disabled={busy}>Add team result</button></div>
              </form>
            )}
          </div>
          <div><h3 className="mb-2 font-semibold">Members&apos; recorded matches <span className="badge">self-recorded</span></h3><StatBlock s={d.stats.members} label="tagged member matches" />
            {d.linkedMatches.length > 0 && <ul className="mt-3 grid gap-1 text-sm">{d.linkedMatches.slice(0, 15).map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2"><span>{fmtDate(m.playedAt)} · {mapName(m.map)} · <strong>{m.roundsWon}–{m.roundsLost}</strong> <span className="text-dim">({m.player})</span></span>{(m.mine || captain) && <button className="text-blue-2 underline" onClick={() => run(() => del(`/matches/${m.id}`))}>Untag</button>}</li>)}</ul>}
            {taggable.length > 0 ? (
              <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { const f = form(e); void run(() => post("/matches", { type: "link", matchRecordId: f.get("rec") }), "Match tagged to the team."); }}>
                <div className="min-w-0 flex-1"><label className="label" htmlFor="lk-rec">Tag one of your recorded matches</label><select id="lk-rec" name="rec" className="select">{taggable.map((m) => <option key={m.id} value={m.id}>{fmtDate(m.playedAt)} · {mapName(m.map)} · {m.roundsWon}–{m.roundsLost}</option>)}</select></div>
                <button className="btn btn-ghost btn-sm" disabled={busy}>Tag match</button>
              </form>
            ) : <p className="hint">{myMatches.length ? "All your recorded matches are tagged. " : ""}Record matches in <a className="text-blue-2 underline" href="/match-review">Match Review</a> to tag them here.</p>}
          </div>
        </div>
      </Section>

      <Section id="configs" title="Shared configs" lead="Members can share configs from their Config Vault. The team gets a read-only copy view; only the owner can edit it in their vault.">
        {d.configs.length === 0 ? <p className="text-sm text-mute">No configs shared yet.</p> : (
          <ul className="grid gap-2">{d.configs.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3"><span className="min-w-0 break-words"><strong>{c.name}</strong> <span className="text-sm text-mute">v{c.version} · shared by {c.sharedBy}</span></span>
              <span className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={() => openConfig(c.id)}>View</button>{(c.mine || captain) && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => del(`/configs/${c.id}`))}>Unshare</button>}</span></li>))}</ul>
        )}
        {cfgView && (
          <div className="mt-3 rounded-lg border border-line p-3">
            <div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-semibold">{cfgView.name} <span className="badge">read-only</span></h3><button className="btn btn-ghost btn-sm" onClick={() => setCfgView(null)}>Close</button></div>
            {cfgView.compat && cfgView.compat.cheats.length > 0 && <p className="mb-2 text-sm text-[#fde68a]">{cfgView.compat.cheats.length} command(s) need sv_cheats and do nothing in matchmaking.</p>}
            <pre className="mono max-h-80 overflow-auto whitespace-pre-wrap break-words rounded bg-ink p-3 text-xs">{cfgView.text}</pre>
            <button className="btn btn-ghost btn-sm mt-2" onClick={() => { void navigator.clipboard?.writeText(cfgView.text); setMsg("Copied."); }}>Copy text</button>
          </div>
        )}
        {myConfigs.length > 0 ? (
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { const f = form(e); void run(() => post("/configs", { configId: f.get("cfg") }), "Config shared with the team."); }}>
            <div className="min-w-0 flex-1"><label className="label" htmlFor="sh-cfg">Share one of your saved configs</label><select id="sh-cfg" name="cfg" className="select">{myConfigs.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.tool})</option>)}</select></div>
            <button className="btn btn-ghost btn-sm" disabled={busy}>Share</button>
          </form>
        ) : <p className="hint">Save configs in your <a className="text-blue-2 underline" href="/vault">Config Vault</a> to share them here.</p>}
      </Section>

      <Section id="members" title="Members & roles" lead="Owner: everything, including roles and ownership. Captains: schedule, results, invites and removing members. Members: notes, boards, shared configs and tagged matches.">
        <ul className="grid gap-2">{d.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
            <span className="flex min-w-0 items-center gap-2">{/* eslint-disable-next-line @next/next/no-img-element */}{m.avatarUrl && <img src={m.avatarUrl} alt="" width={28} height={28} className="rounded" />}<span className="break-words font-semibold">{m.personaName}</span><span className="badge">{m.role.toLowerCase()}</span>{m.isMe && <span className="text-xs text-dim">you</span>}</span>
            {!m.isMe && (
              <span className="flex flex-wrap gap-2">
                {owner && m.role === "MEMBER" && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => members({ action: "promote", memberId: m.id }, "Promoted to captain.")}>Make captain</button>}
                {owner && m.role === "CAPTAIN" && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => members({ action: "demote", memberId: m.id }, "Changed to member.")}>Make member</button>}
                {owner && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm(`Make ${m.personaName} the owner? You become a captain.`)) void members({ action: "transfer", memberId: m.id }, "Ownership transferred."); }}>Transfer ownership</button>}
                {RANK[role] > RANK[m.role] && captain && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm(`Remove ${m.personaName} from the team?`)) void members({ action: "remove", memberId: m.id }, "Member removed."); }}>Remove</button>}
              </span>
            )}
          </li>))}</ul>
        {captain && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <form className="grid gap-2" onSubmit={(e) => { const f = form(e); void run(() => post("/members", { action: "invite_link", days: Number(f.get("days")), maxUses: Number(f.get("uses")) }), "Invite link created. Copy it now: it is shown only once.").then((r) => { if (r) setInviteUrl(String((r as { url: string }).url)); }); }}>
              <h3 className="font-semibold">Invite link</h3>
              <div className="grid grid-cols-2 gap-2"><div><label className="label" htmlFor="il-days">Expires after (days)</label><input id="il-days" name="days" type="number" min={1} max={30} defaultValue={7} className="input" /></div><div><label className="label" htmlFor="il-uses">Uses</label><input id="il-uses" name="uses" type="number" min={1} max={20} defaultValue={1} className="input" /></div></div>
              <div><button className="btn btn-ghost btn-sm" disabled={busy}>Create link</button></div>
              {inviteUrl && <p className="break-all rounded bg-ink p-2 text-sm"><span className="mono">{inviteUrl}</span> <button type="button" className="text-blue-2 underline" onClick={() => void navigator.clipboard?.writeText(inviteUrl)}>Copy</button></p>}
            </form>
            <form className="grid gap-2" onSubmit={(e) => { const f = form(e); void run(() => post("/members", { action: "invite_user", who: f.get("who") }), "Invite sent. It appears on their Teams page.").then((r) => { if (r) f.el.reset(); }); }}>
              <h3 className="font-semibold">Invite a registered player</h3>
              <label className="label" htmlFor="iu-who">SteamID64 or exact CS2Police name</label>
              <input id="iu-who" name="who" className="input" required maxLength={64} placeholder="7656119…" />
              <div><button className="btn btn-ghost btn-sm" disabled={busy}>Send invite</button></div>
            </form>
          </div>
        )}
        {captain && d.invites.length > 0 && (
          <div className="mt-4"><h3 className="mb-2 font-semibold">Open invites</h3>
            <ul className="grid gap-1 text-sm">{d.invites.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-2"><span>{i.kind === "link" ? `Link · ${i.uses}/${i.maxUses} used` : `Invite to ${i.invited}`} · expires {fmtDateTime(i.expiresAt)}</span><button className="text-blue-2 underline" disabled={busy} onClick={() => members({ action: "revoke_invite", inviteId: i.id }, "Invite revoked.")}>Revoke</button></li>)}</ul></div>
        )}
        {captain && (
          <form className="mt-4 grid gap-2" onSubmit={(e) => { const f = form(e); void run(() => api(base, { method: "PATCH", body: JSON.stringify({ name: f.get("name"), tag: f.get("tag") || null, favoriteMaps: f.all("fav") }) }), "Team settings saved."); }}>
            <h3 className="font-semibold">Team settings</h3>
            <div className="grid gap-2 sm:grid-cols-2"><div><label className="label" htmlFor="ts-name">Name</label><input id="ts-name" name="name" className="input" defaultValue={d.team.name} maxLength={40} required /></div><div><label className="label" htmlFor="ts-tag">Tag</label><input id="ts-tag" name="tag" className="input" defaultValue={d.team.tag ?? ""} maxLength={6} /></div></div>
            <fieldset><legend className="label">Favorite maps</legend><div className="flex flex-wrap gap-2">{maps.map((m) => <label key={m.slug} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2 text-sm"><input type="checkbox" name="fav" value={m.slug} defaultChecked={d.team.favoriteMaps.includes(m.slug)} />{m.name}</label>)}</div></fieldset>
            <div><button className="btn btn-ghost btn-sm" disabled={busy}>Save settings</button></div>
          </form>
        )}
        {!captain && d.team.favoriteMaps.length > 0 && <p className="mt-3 text-sm text-mute">Favorite maps: {d.team.favoriteMaps.map(mapName).join(", ")}</p>}
      </Section>
    </div>
  );
}
