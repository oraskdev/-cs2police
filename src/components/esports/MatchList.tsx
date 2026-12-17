"use client";
import Link from "next/link";
import { useId, useState } from "react";
import type { MatchView } from "@/lib/esports/data";
import { LocalTime, useMounted } from "./LocalTime";
import { useFollows } from "./FollowButton";

const TIER_LABEL: Record<string, string> = { s: "S-tier", a: "A-tier", b: "B-tier", c: "C-tier", d: "D-tier", unranked: "Unranked" };
const STATUS: Record<string, { label: string; cls: string }> = {
  running: { label: "Live", cls: "badge-danger" },
  not_started: { label: "Scheduled", cls: "badge-blue" },
  postponed: { label: "Postponed", cls: "badge-warn" },
  finished: { label: "Final", cls: "badge-ok" },
  canceled: { label: "Cancelled", cls: "badge-warn" },
};

/** Day key in the viewer's timezone once mounted, UTC before (so server and first client render agree). */
function dayKey(iso: string, local: boolean): string {
  if (!local) return iso.slice(0, 10);
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function MatchRow({ m, showTournament }: { m: MatchView; showTournament: boolean }) {
  const st = STATUS[m.status] ?? { label: m.status, cls: "" };
  const [a, b] = m.opponents;
  const team = (t: MatchView["opponents"][number] | undefined) =>
    !t ? <span className="text-dim">To be decided</span>
      : t.href ? <Link href={t.href} prefetch={false} className={`underline-offset-4 hover:text-blue-2 hover:underline ${t.winner ? "font-bold text-silver" : ""}`}>{t.name}</Link>
      : <span className={t.winner ? "font-bold text-silver" : ""}>{t.name}</span>;
  const hasScore = m.opponents.some((o) => o.score !== null) && m.status !== "not_started";
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3 last:border-0" data-match-id={m.id}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-xs text-dim">
          <span className={`badge ${st.cls}`}>{m.status === "running" && <span className="live-dot mr-1" aria-hidden="true" />}{st.label}</span>
          {m.status === "not_started" && m.opponents.length === 2 && <Link className="text-xs text-blue-2 underline" href={`/cs2-predictions#match-${m.id}`} prefetch={false}>CS2 match preview</Link>}
          <LocalTime iso={m.at} className="mono" />
          {m.bestOf ? <span>Best of {m.bestOf}</span> : null}
          {m.tournament.tier && <span>{TIER_LABEL[m.tournament.tier] ?? m.tournament.tier}</span>}
        </p>
        <p className="mt-1 text-base">
          {team(a)} <span className="mono mx-1 text-dim">{hasScore ? `${a?.score ?? 0} : ${b?.score ?? 0}` : "vs"}</span> {team(b)}
          {m.forfeit && <span className="ml-2 text-xs text-dim">(forfeit)</span>}
          {m.draw && <span className="ml-2 text-xs text-dim">(draw)</span>}
        </p>
        {showTournament && (m.tournament.leagueName || m.tournament.name) && (
          <p className="mt-0.5 text-sm text-mute">
            {m.tournament.slug ? <Link href={`/esports/tournaments/${m.tournament.slug}`} prefetch={false} className="underline-offset-4 hover:text-blue-2 hover:underline">{[m.tournament.leagueName, m.tournament.serieName, m.tournament.name].filter(Boolean).join(" · ")}</Link> : [m.tournament.leagueName, m.tournament.serieName, m.tournament.name].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
      {m.streams.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {m.streams.slice(0, 3).map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener nofollow" className="btn btn-ghost btn-sm">Official stream{s.language ? ` (${s.language.toUpperCase()})` : ""}</a>
          ))}
        </div>
      )}
    </li>
  );
}

/** Match list with optional date (viewer's timezone) and tier filters. Filtering happens in the browser only. */
export function MatchList({ matches, filters = false, showTournament = true, empty, myTeams = false }: { matches: MatchView[]; filters?: boolean; showTournament?: boolean; empty: string; myTeams?: boolean }) {
  const mounted = useMounted();
  const id = useId();
  const [day, setDay] = useState("");
  const [tier, setTier] = useState("");
  const [mine, setMine] = useState(false);
  const follows = useFollows(myTeams);
  const followed = follows.team;
  const canFilterMine = myTeams && follows.signedIn && followed.size > 0;
  const isMine = (m: MatchView) => m.opponents.some((o) => followed.has(o.id)) || (m.tournament.id !== null && follows.tournament.has(m.tournament.id));
  const days = [...new Set(matches.filter((m) => m.at).map((m) => dayKey(m.at!, mounted)))];
  const tiers = [...new Set(matches.map((m) => m.tournament.tier).filter((t): t is string => !!t))].sort();
  const shown = matches.filter((m) => (!day || (m.at && dayKey(m.at, mounted) === day)) && (!tier || m.tournament.tier === tier) && (!mine || !canFilterMine || isMine(m)));
  if (matches.length === 0) return <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">{empty}</p>;
  return (
    <div>
      {((filters && (days.length > 1 || tiers.length > 1)) || canFilterMine) && (
        <div className="mb-2 flex flex-wrap items-end gap-3">
          {canFilterMine && (
            <label className="flex min-h-9 items-center gap-2 text-sm text-mute">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} data-testid="my-teams-filter" />
              My teams and tournaments
            </label>
          )}
          {filters && days.length > 1 && (
            <label className="text-sm text-mute" htmlFor={`${id}-day`}>
              <span className="block">Date ({mounted ? "your time zone" : "UTC"})</span>
              <select id={`${id}-day`} className="input h-9 w-auto py-0" value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="">All dates</option>
                {days.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          )}
          {filters && tiers.length > 1 && (
            <label className="text-sm text-mute" htmlFor={`${id}-tier`}>
              <span className="block">Tier</span>
              <select id={`${id}-tier`} className="input h-9 w-auto py-0" value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="">All tiers</option>
                {tiers.map((t) => <option key={t} value={t}>{TIER_LABEL[t] ?? t}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <ol aria-live="polite">{shown.map((m) => <MatchRow key={m.id} m={m} showTournament={showTournament} />)}</ol>
      {shown.length === 0 && <p className="mt-3 text-mute">No matches for that filter.</p>}
    </div>
  );
}
