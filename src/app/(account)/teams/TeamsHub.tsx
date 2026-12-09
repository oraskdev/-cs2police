"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, fmtDateTime } from "@/components/community/api";
import { ReportButton } from "@/components/community/ReportButton";
import type { ListingView } from "@/lib/community/finder";

type Options = { regions: string[]; languages: string[]; roles: string[]; goals: string[]; days: string[]; maps: { slug: string; name: string }[] };
type Slot = { day: number; from: string; to: string };
type MyListing = { visibility: string; region: string; languages: string[]; skillKind: string; skillValue: string; maps: string[]; roles: string[]; availability: Slot[]; timezone: string; goal: string; lookingFor: string; about: string; discordHandle: string | null; hiddenByAdmin: boolean; hiddenReason: string | null; updatedAt: string };
type Contacts = {
  incoming: { id: string; from: { personaName: string; avatarUrl: string | null }; message: string; status: string; createdAt: string }[];
  outgoing: { id: string; to: { personaName: string; avatarUrl: string | null }; message: string; status: string; createdAt: string; revealed: { steamProfile?: string; discord?: string } | null }[];
};
type Me = { listing: MyListing | null; contacts: Contacts; blocks: { id: string; personaName: string; createdAt: string }[] };
type Teams = { teams: { id: string; name: string; tag: string | null; role: string; members: number; hidden: boolean }[]; invites: { id: string; team: { name: string; tag: string | null }; expiresAt: string }[] };

const TAB_LABEL = { find: "Find players", listing: "My listing", requests: "Contact requests", teams: "My teams" } as const;
type Tab = keyof typeof TAB_LABEL;
const GOAL_LABEL: Record<string, string> = { competitive: "Competitive", casual: "Casual", both: "Competitive or casual" };
const LOOKING: Record<string, string> = { team: "Looking for a team", players: "Recruiting players", both: "Team or players" };
const VIS: [string, string, string][] = [
  ["HIDDEN", "Hidden", "Only you can see it. Nobody can contact you."],
  ["SIGNED_IN", "Signed-in players only", "Visible to players signed in with Steam."],
  ["PUBLIC", "Public listing", "Visible to anyone with the link, but never indexed by search engines."],
];
const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

function Chips({ items }: { items: string[] }) {
  return <span className="flex flex-wrap gap-1">{items.map((i) => <span key={i} className="badge">{i}</span>)}</span>;
}

export function TeamsHub({ signedIn, tab: initialTab, initialListings, options }: { signedIn: boolean; tab: Tab; initialListings: ListingView[]; options: Options }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [listings, setListings] = useState<ListingView[]>(initialListings);
  const [me, setMe] = useState<Me | null>(null);
  const [teams, setTeams] = useState<Teams | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactFor, setContactFor] = useState<string | null>(null);
  const [contactMsg, setContactMsg] = useState("");
  const mapName = (s: string) => options.maps.find((m) => m.slug === s)?.name ?? s;

  const loadMe = useCallback(async () => { if (signedIn) { try { setMe(await api<Me>("/api/team-finder/me")); } catch (e) { setErr((e as Error).message); } } }, [signedIn]);
  const loadTeams = useCallback(async () => { if (signedIn) { try { setTeams(await api<Teams>("/api/teams")); } catch (e) { setErr((e as Error).message); } } }, [signedIn]);
  useEffect(() => { void loadMe(); void loadTeams(); }, [loadMe, loadTeams]);

  function go(t: Tab) {
    setTab(t); setErr(null); setMsg(null);
    const u = new URL(window.location.href); if (t === "find") u.searchParams.delete("tab"); else u.searchParams.set("tab", t);
    window.history.replaceState(null, "", u.toString());
  }
  async function run<T>(fn: () => Promise<T>, ok?: string): Promise<T | null> {
    setBusy(true); setErr(null); setMsg(null);
    try { const r = await fn(); if (ok) setMsg(ok); return r; } catch (e) { setErr((e as Error).message); return null; } finally { setBusy(false); }
  }

  async function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = new URLSearchParams();
    for (const [k, v] of new FormData(e.currentTarget)) if (String(v)) q.set(k, String(v));
    const r = await run(() => api<{ listings: ListingView[] }>(`/api/team-finder?${q}`));
    if (r) setListings(r.listings);
  }

  /* ───────── Listing editor state ───────── */
  const blank: MyListing = { visibility: "HIDDEN", region: options.regions[0], languages: ["English"], skillKind: "self", skillValue: "", maps: [], roles: [], availability: [], timezone: localTz(), goal: "both", lookingFor: "team", about: "", discordHandle: null, hiddenByAdmin: false, hiddenReason: null, updatedAt: "" };
  const [draft, setDraft] = useState<MyListing>(blank);
  useEffect(() => { if (me?.listing) setDraft(me.listing); }, [me?.listing]);
  const toggle = (k: "languages" | "maps" | "roles", v: string) => setDraft((d) => ({ ...d, [k]: d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v] }));

  async function saveListing(e: FormEvent) {
    e.preventDefault();
    const body = { visibility: draft.visibility, region: draft.region, languages: draft.languages, skillKind: draft.skillKind, skillValue: draft.skillValue, maps: draft.maps, roles: draft.roles, availability: draft.availability, timezone: draft.timezone, goal: draft.goal, lookingFor: draft.lookingFor, about: draft.about, discordHandle: draft.discordHandle || null };
    const r = await run(() => api("/api/team-finder", { method: "PUT", body: JSON.stringify(body) }), "Listing saved.");
    if (r) await loadMe();
  }

  const tabs: Tab[] = signedIn ? ["find", "listing", "requests", "teams"] : ["find"];
  const pending = me?.contacts.incoming.filter((r) => r.status === "PENDING").length ?? 0;

  return (
    <div className="mt-6">
      <div role="tablist" aria-label="Team Finder sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} aria-controls={`panel-${t}`} id={`tab-${t}`} onClick={() => go(t)}
            className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-3 text-sm font-semibold ${tab === t ? "border-blue bg-[rgba(66,141,255,.1)] text-silver" : "border-transparent text-mute hover:text-silver"}`}>
            {TAB_LABEL[t]}{t === "requests" && pending > 0 && <span className="badge badge-warn">{pending}</span>}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="mt-3">
        {err && <p role="alert" className="rounded-lg border border-[#7a2d3a] bg-[rgba(255,107,107,.08)] p-3 text-sm text-[#ffd4d4]">{err}</p>}
        {msg && <p className="rounded-lg border border-[#1f6b3d] bg-[rgba(74,222,128,.08)] p-3 text-sm text-[#bbf7d0]">{msg}</p>}
      </div>

      {tab === "find" && (
        <div role="tabpanel" id="panel-find" aria-labelledby="tab-find" className="mt-4 grid gap-5">
          {!signedIn && <p className="panel p-4 text-sm text-mute"><a className="text-blue-2 underline" href="/signin?next=/teams">Sign in with Steam</a> to see more listings, post your own and contact players. You only see public listings now.</p>}
          <form onSubmit={search} className="panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filter listings">
            <div><label className="label" htmlFor="f-region">Region</label><select id="f-region" name="region" className="select"><option value="">Any</option>{options.regions.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><label className="label" htmlFor="f-lang">Language</label><select id="f-lang" name="language" className="select"><option value="">Any</option>{options.languages.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><label className="label" htmlFor="f-map">Map</label><select id="f-map" name="map" className="select"><option value="">Any</option>{options.maps.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}</select></div>
            <div><label className="label" htmlFor="f-role">Role</label><select id="f-role" name="role" className="select"><option value="">Any</option>{options.roles.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><label className="label" htmlFor="f-goal">Goal</label><select id="f-goal" name="goal" className="select"><option value="">Any</option><option value="competitive">Competitive</option><option value="casual">Casual</option></select></div>
            <div><label className="label" htmlFor="f-skill">Rank type</label><select id="f-skill" name="skillKind" className="select"><option value="">Any</option><option value="premier">Premier rating</option><option value="faceit">FACEIT level</option><option value="self">Self-described skill</option></select></div>
            <div><label className="label" htmlFor="f-day">Available on</label><select id="f-day" name="day" className="select"><option value="">Any day</option>{options.days.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></div>
            <div><label className="label" htmlFor="f-look">Looking for</label><select id="f-look" name="lookingFor" className="select"><option value="">Anything</option><option value="team">Players looking for a team</option><option value="players">Teams recruiting</option></select></div>
            <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="f-q">Search text</label><input id="f-q" name="q" className="input" maxLength={60} placeholder="e.g. AWP, IGL, 15k" /></div>
            <div className="flex items-end"><button className="btn btn-primary w-full" disabled={busy}>Search</button></div>
          </form>
          {listings.length === 0 ? <p className="panel p-4 text-sm text-mute">No listings match. Try fewer filters{signedIn ? ", or post your own listing so others can find you" : ""}.</p> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {listings.map((l) => (
                <li key={l.id} className="panel grid content-start gap-2 p-4">
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.avatarUrl && <img src={l.avatarUrl} alt="" width={36} height={36} className="rounded" />}
                    <div className="min-w-0"><p className="break-words font-semibold">{l.personaName}{l.mine && <span className="ml-2 badge badge-blue">you</span>}</p><p className="text-sm text-mute">{l.region} · {LOOKING[l.lookingFor]} · {GOAL_LABEL[l.goal]}</p></div>
                  </div>
                  <p className="text-sm"><span className="text-dim">Rank:</span> {l.skill.label}</p>
                  <div className="text-sm"><span className="text-dim">Languages:</span> <Chips items={l.languages} /></div>
                  {l.roles.length > 0 && <div className="text-sm"><span className="text-dim">Roles:</span> <Chips items={l.roles} /></div>}
                  {l.maps.length > 0 && <div className="text-sm"><span className="text-dim">Maps:</span> <Chips items={l.maps.map(mapName)} /></div>}
                  {l.availability.length > 0 && <p className="text-sm"><span className="text-dim">Available ({l.timezone}):</span> {l.availability.map((s) => `${options.days[s.day]} ${s.from}–${s.to}`).join(", ")}</p>}
                  {l.about && <p className="whitespace-pre-wrap break-words text-sm text-[#cdd8ea]">{l.about}</p>}
                  {signedIn && !l.mine && (
                    <div className="mt-1 flex flex-wrap gap-2">
                      <button className="btn btn-primary btn-sm" onClick={() => { setContactFor(contactFor === l.id ? null : l.id); setContactMsg(""); }}>Request contact</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { if (confirm(`Block ${l.personaName}? You will no longer see each other in Team Finder.`)) { if (await run(() => api("/api/team-finder/block", { method: "POST", body: JSON.stringify({ listingId: l.id }) }), "Player blocked.")) { setListings((x) => x.filter((y) => y.id !== l.id)); void loadMe(); } } }}>Block</button>
                      <ReportButton kind="listing" id={l.id} />
                    </div>
                  )}
                  {contactFor === l.id && (
                    <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => api<{ linksRemoved: number }>("/api/team-finder/contact", { method: "POST", body: JSON.stringify({ listingId: l.id, message: contactMsg }) }), "Request sent. You will see their contact details under Contact requests if they accept."); if (r) { setContactFor(null); void loadMe(); if (r.linksRemoved) setMsg(`Request sent. ${r.linksRemoved} link(s) were removed from your message.`); } }}>
                      <label className="label" htmlFor={`cm-${l.id}`}>Short message (links are removed)</label>
                      <textarea id={`cm-${l.id}`} className="textarea" required minLength={10} maxLength={500} value={contactMsg} onChange={(e) => setContactMsg(e.target.value)} placeholder="Who you are, your rank, when you play." />
                      <p className="hint !mt-0">They see your Steam name and this message. Your own contact details are not shared.</p>
                      <div><button className="btn btn-primary btn-sm" disabled={busy}>Send request</button></div>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "listing" && signedIn && (
        <form role="tabpanel" id="panel-listing" aria-labelledby="tab-listing" onSubmit={saveListing} className="panel mt-4 grid gap-4 p-4 md:p-5">
          {me?.listing?.hiddenByAdmin && <p role="alert" className="rounded-lg border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]">Moderators hid this listing{me.listing.hiddenReason ? `: ${me.listing.hiddenReason}` : "."} Contact support if you think this is a mistake.</p>}
          <fieldset><legend className="label">Who can see your listing</legend>
            <div className="grid gap-2 md:grid-cols-3">{VIS.map(([v, l, h]) => (
              <label key={v} className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${draft.visibility === v ? "border-blue bg-[rgba(66,141,255,.08)]" : "border-line"}`}>
                <input type="radio" name="visibility" value={v} checked={draft.visibility === v} onChange={() => setDraft({ ...draft, visibility: v })} /><span><strong className="block">{l}</strong><span className="text-mute">{h}</span></span>
              </label>))}</div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label" htmlFor="l-region">Region</label><select id="l-region" className="select" value={draft.region} onChange={(e) => setDraft({ ...draft, region: e.target.value })}>{options.regions.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><label className="label" htmlFor="l-kind">Rank type</label><select id="l-kind" className="select" value={draft.skillKind} onChange={(e) => setDraft({ ...draft, skillKind: e.target.value })}><option value="premier">Premier rating</option><option value="faceit">FACEIT level</option><option value="self">Describe my skill</option></select></div>
            <div><label className="label" htmlFor="l-skill">{draft.skillKind === "premier" ? "Premier rating" : draft.skillKind === "faceit" ? "FACEIT level" : "Skill level"}</label><input id="l-skill" className="input" required maxLength={40} value={draft.skillValue} onChange={(e) => setDraft({ ...draft, skillValue: e.target.value })} placeholder={draft.skillKind === "premier" ? "15,000" : draft.skillKind === "faceit" ? "Level 7" : "Intermediate"} /><p className="hint">Shown as self-declared. We do not verify it.</p></div>
            <div><label className="label" htmlFor="l-goal">Goal</label><select id="l-goal" className="select" value={draft.goal} onChange={(e) => setDraft({ ...draft, goal: e.target.value })}><option value="competitive">Competitive</option><option value="casual">Casual</option><option value="both">Both</option></select></div>
            <div><label className="label" htmlFor="l-look">I am</label><select id="l-look" className="select" value={draft.lookingFor} onChange={(e) => setDraft({ ...draft, lookingFor: e.target.value })}><option value="team">Looking for a team</option><option value="players">Recruiting players</option><option value="both">Open to both</option></select></div>
            <div><label className="label" htmlFor="l-tz">Time zone</label><input id="l-tz" className="input" required maxLength={64} value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="l-discord">Discord username (private)</label><input id="l-discord" className="input" maxLength={40} value={draft.discordHandle ?? ""} onChange={(e) => setDraft({ ...draft, discordHandle: e.target.value })} /><p className="hint">Never shown on your listing. Shared only with a player whose request you accept, and only if you tick it.</p></div>
          </div>
          {([["languages", "Languages (up to 5)", options.languages], ["roles", "Roles (up to 4)", options.roles]] as const).map(([k, l, vals]) => (
            <fieldset key={k}><legend className="label">{l}</legend><div className="flex flex-wrap gap-2">{vals.map((v) => <label key={v} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2 text-sm"><input type="checkbox" checked={draft[k].includes(v)} onChange={() => toggle(k, v)} />{v}</label>)}</div></fieldset>
          ))}
          <fieldset><legend className="label">Preferred maps</legend><div className="flex flex-wrap gap-2">{options.maps.map((m) => <label key={m.slug} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2 text-sm"><input type="checkbox" checked={draft.maps.includes(m.slug)} onChange={() => toggle("maps", m.slug)} />{m.name}</label>)}</div></fieldset>
          <fieldset><legend className="label">Availability (in your time zone)</legend>
            <ul className="grid gap-2">{draft.availability.map((s, i) => (
              <li key={i} className="flex flex-wrap items-end gap-2">
                <label className="sr-only" htmlFor={`av-d-${i}`}>Day</label><select id={`av-d-${i}`} className="select !w-28" value={s.day} onChange={(e) => setDraft({ ...draft, availability: draft.availability.map((x, j) => (j === i ? { ...x, day: Number(e.target.value) } : x)) })}>{options.days.map((d, j) => <option key={d} value={j}>{d}</option>)}</select>
                <label className="sr-only" htmlFor={`av-f-${i}`}>From</label><input id={`av-f-${i}`} type="time" className="input !w-32" value={s.from} onChange={(e) => setDraft({ ...draft, availability: draft.availability.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} />
                <span className="pb-3 text-mute">to</span>
                <label className="sr-only" htmlFor={`av-t-${i}`}>To</label><input id={`av-t-${i}`} type="time" className="input !w-32" value={s.to} onChange={(e) => setDraft({ ...draft, availability: draft.availability.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft({ ...draft, availability: draft.availability.filter((_, j) => j !== i) })}>Remove</button>
              </li>))}</ul>
            {draft.availability.length < 14 && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setDraft({ ...draft, availability: [...draft.availability, { day: 4, from: "19:00", to: "23:00" }] })}>Add time window</button>}
          </fieldset>
          <div><label className="label" htmlFor="l-about">About you</label><textarea id="l-about" className="textarea" maxLength={600} value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} placeholder="Play style, what you are looking for. Links are removed." /></div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={busy}>Save listing</button>
            {me?.listing && <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => { if (confirm("Delete your listing? It disappears immediately.")) { if (await run(() => api("/api/team-finder", { method: "DELETE" }), "Listing deleted.")) { setDraft(blank); await loadMe(); } } }}>Delete listing</button>}
          </div>
        </form>
      )}

      {tab === "requests" && signedIn && (
        <div role="tabpanel" id="panel-requests" aria-labelledby="tab-requests" className="mt-4 grid gap-5">
          <section className="panel p-4" aria-labelledby="in-h"><h2 id="in-h" className="text-lg font-bold">Received</h2>
            {!me ? <p className="text-sm text-mute">Loading…</p> : me.contacts.incoming.length === 0 ? <p className="text-sm text-mute">No requests.</p> : (
              <ul className="mt-2 grid gap-3">{me.contacts.incoming.map((r) => <IncomingRow key={r.id} r={r} hasDiscord={!!me.listing?.discordHandle} busy={busy} run={run} reload={loadMe} />)}</ul>
            )}
          </section>
          <section className="panel p-4" aria-labelledby="out-h"><h2 id="out-h" className="text-lg font-bold">Sent</h2>
            {!me ? <p className="text-sm text-mute">Loading…</p> : me.contacts.outgoing.length === 0 ? <p className="text-sm text-mute">You have not contacted anyone yet.</p> : (
              <ul className="mt-2 grid gap-2">{me.contacts.outgoing.map((r) => (
                <li key={r.id} className="rounded-lg border border-line p-3 text-sm">
                  <p><strong>{r.to.personaName}</strong> · <span className={`badge ${r.status === "ACCEPTED" ? "badge-ok" : r.status === "PENDING" ? "badge-warn" : ""}`}>{r.status.toLowerCase()}</span> · {fmtDateTime(r.createdAt)}</p>
                  {r.revealed && (r.revealed.steamProfile || r.revealed.discord) && <p className="mt-1">Shared with you: {r.revealed.steamProfile && <a className="text-blue-2 underline" href={r.revealed.steamProfile} target="_blank" rel="noopener nofollow noreferrer">Steam profile</a>}{r.revealed.steamProfile && r.revealed.discord && " · "}{r.revealed.discord && <>Discord <span className="mono">{r.revealed.discord}</span></>}</p>}
                  {r.status === "PENDING" && <button className="mt-1 text-blue-2 underline" disabled={busy} onClick={async () => { if (await run(() => api(`/api/team-finder/contact/${r.id}`, { method: "POST", body: JSON.stringify({ action: "withdraw" }) }), "Request withdrawn.")) void loadMe(); }}>Withdraw</button>}
                </li>))}</ul>
            )}
            <p className="hint">Limits: 10 requests a day, one open request per player, and the same text to at most 3 players a day.</p>
          </section>
          <section className="panel p-4" aria-labelledby="bl-h"><h2 id="bl-h" className="text-lg font-bold">Blocked players</h2>
            {!me || me.blocks.length === 0 ? <p className="text-sm text-mute">Nobody blocked.</p> : (
              <ul className="mt-2 grid gap-1 text-sm">{me.blocks.map((b) => <li key={b.id} className="flex items-center justify-between gap-2">{b.personaName}<button className="text-blue-2 underline" disabled={busy} onClick={async () => { if (await run(() => api(`/api/team-finder/block?id=${b.id}`, { method: "DELETE" }), "Unblocked.")) void loadMe(); }}>Unblock</button></li>)}</ul>
            )}
          </section>
        </div>
      )}

      {tab === "teams" && signedIn && (
        <div role="tabpanel" id="panel-teams" aria-labelledby="tab-teams" className="mt-4 grid gap-5 lg:grid-cols-2">
          <section className="panel p-4" aria-labelledby="mt-h"><h2 id="mt-h" className="text-lg font-bold">Your teams</h2>
            {!teams ? <p className="text-sm text-mute">Loading…</p> : teams.teams.length === 0 ? <p className="mt-1 text-sm text-mute">You are not in a team yet.</p> : (
              <ul className="mt-2 grid gap-2">{teams.teams.map((t) => (
                <li key={t.id}><Link href={`/teams/${t.id}`} className="panel-hover flex items-center justify-between gap-2 rounded-lg border border-line p-3"><span className="min-w-0 break-words font-semibold">{t.name}{t.tag && <span className="text-mute"> [{t.tag}]</span>}</span><span className="text-sm text-mute">{t.role.toLowerCase()} · {t.members} member{t.members === 1 ? "" : "s"}</span></Link></li>))}</ul>
            )}
            {teams && teams.invites.length > 0 && (
              <div className="mt-4"><h3 className="font-semibold">Invitations</h3>
                <ul className="mt-2 grid gap-2">{teams.invites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"><span><strong>{i.team.name}</strong> · expires {fmtDateTime(i.expiresAt)}</span>
                    <span className="flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy} onClick={async () => { const r = await run(() => api<{ teamId: string }>(`/api/teams/invites/${i.id}`, { method: "POST", body: JSON.stringify({ accept: true }) })); if (r) window.location.href = `/teams/${r.teamId}`; }}>Join</button>
                      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { if (await run(() => api(`/api/teams/invites/${i.id}`, { method: "POST", body: JSON.stringify({ accept: false }) }), "Invitation declined.")) void loadTeams(); }}>Decline</button></span></li>))}</ul></div>
            )}
          </section>
          <section className="panel p-4" aria-labelledby="ct-h"><h2 id="ct-h" className="text-lg font-bold">Create a team</h2>
            <p className="mt-1 text-sm text-mute">You become the owner. The workspace is private: only members can open it.</p>
            <form className="mt-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const r = await run(() => api<{ id: string }>("/api/teams", { method: "POST", body: JSON.stringify({ name: String(f.get("name")), tag: String(f.get("tag") ?? "") || null }) })); if (r) window.location.href = `/teams/${r.id}`; }}>
              <label className="label" htmlFor="nt-name">Team name</label><input id="nt-name" name="name" className="input" required minLength={2} maxLength={40} />
              <label className="label" htmlFor="nt-tag">Tag (optional)</label><input id="nt-tag" name="tag" className="input" maxLength={6} pattern="[A-Za-z0-9!?._\-]*" />
              <div><button className="btn btn-primary" disabled={busy}>Create team</button></div>
            </form>
            <p className="mt-4 text-sm text-mute">Running a cup? Use the <Link className="text-blue-2 underline" href="/tournaments">tournament organizer</Link>.</p>
          </section>
        </div>
      )}
    </div>
  );
}

function IncomingRow({ r, hasDiscord, busy, run, reload }: { r: Contacts["incoming"][number]; hasDiscord: boolean; busy: boolean; run: <T>(fn: () => Promise<T>, ok?: string) => Promise<T | null>; reload: () => Promise<void> }) {
  const [steam, setSteam] = useState(true);
  const [discord, setDiscord] = useState(hasDiscord);
  const post = (body: unknown, ok: string) => run(() => api(`/api/team-finder/contact/${r.id}`, { method: "POST", body: JSON.stringify(body) }), ok).then((x) => { if (x) void reload(); });
  return (
    <li className="rounded-lg border border-line p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">{/* eslint-disable-next-line @next/next/no-img-element */}{r.from.avatarUrl && <img src={r.from.avatarUrl} alt="" width={24} height={24} className="rounded" />}<strong>{r.from.personaName}</strong><span className={`badge ${r.status === "ACCEPTED" ? "badge-ok" : "badge-warn"}`}>{r.status.toLowerCase()}</span><span className="text-dim">{fmtDateTime(r.createdAt)}</span></p>
      <p className="mt-2 whitespace-pre-wrap break-words text-[#cdd8ea]">{r.message}</p>
      {r.status === "PENDING" && (
        <div className="mt-2 grid gap-2">
          <fieldset className="flex flex-wrap gap-3"><legend className="sr-only">What to share if you accept</legend>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={steam} onChange={(e) => setSteam(e.target.checked)} />Share my Steam profile link</label>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={discord} disabled={!hasDiscord} onChange={(e) => setDiscord(e.target.checked)} />Share my Discord username{!hasDiscord && " (add one to your listing first)"}</label>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" disabled={busy || (!steam && !discord)} onClick={() => post({ action: "accept", shareSteam: steam, shareDiscord: discord }, "Accepted. They can now see what you chose to share.")}>Accept &amp; share</button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => post({ action: "decline" }, "Declined.")}>Decline</button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { if (confirm("Block this player?")) void run(() => api("/api/team-finder/block", { method: "POST", body: JSON.stringify({ requestId: r.id }) }), "Player blocked.").then(() => reload()); }}>Block</button>
            <ReportButton kind="contact" id={r.id} />
          </div>
        </div>
      )}
    </li>
  );
}
