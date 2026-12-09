"use client";
import Link from "next/link";
import { useId, useState } from "react";
import type { TournamentCard } from "@/lib/esports/data";
import { tournamentTitle } from "@/lib/esports/format";
import { LocalTime } from "./LocalTime";
import { FollowButton } from "./FollowButton";

const TIER_LABEL: Record<string, string> = { s: "S-tier", a: "A-tier", b: "B-tier", c: "C-tier", d: "D-tier", unranked: "Unranked" };
const EVENT_TYPE: Record<string, string> = { online: "Online", offline: "LAN", "online/offline": "Online and LAN" };

export type CalendarData = { running: TournamentCard[]; upcoming: TournamentCard[]; finished: TournamentCard[] };

function Card({ t }: { t: TournamentCard }) {
  const title = tournamentTitle(t);
  return (
    <li className="border-b border-line py-3 last:border-0" data-tournament-id={t.id}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/esports/tournaments/${t.slug}`} prefetch={false} className="min-w-0 font-semibold text-silver underline-offset-4 hover:text-blue-2 hover:underline">{title || t.name}</Link>
        <FollowButton kind="tournament" id={t.id} name={title || t.name} compact />
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
        <span><LocalTime iso={t.beginAt} mode="date" />{t.endAt && <> – <LocalTime iso={t.endAt} mode="date" /></>}</span>
        {t.tier && <span className="badge">{TIER_LABEL[t.tier] ?? t.tier}</span>}
        {t.eventType && EVENT_TYPE[t.eventType] && <span>{EVENT_TYPE[t.eventType]}</span>}
        {t.region && <span>{t.region}</span>}
        {t.prizepool && <span>Prize pool: {t.prizepool}</span>}
        {t.teamCount > 0 && <span>{t.teamCount} teams</span>}
      </p>
    </li>
  );
}

function Group({ title, items, empty }: { title: string; items: TournamentCard[]; empty: string }) {
  return (
    <section className="mt-6">
      <h3 className="text-xl font-bold">{title}</h3>
      {items.length ? <ol className="panel mt-2 px-4 py-1">{items.map((t) => <Card key={t.id} t={t} />)}</ol> : <p className="mt-2 text-sm text-mute">{empty}</p>}
    </section>
  );
}

/** Tournament calendar with a browser-side tier filter. Used by /esports/tournaments and the calendar tool. */
export function TournamentCalendar({ data, limit }: { data: CalendarData; limit?: number }) {
  const id = useId();
  const [tier, setTier] = useState("");
  const all = [...data.running, ...data.upcoming, ...data.finished];
  const tiers = [...new Set(all.map((t) => t.tier).filter((t): t is string => !!t))].sort();
  const f = (xs: TournamentCard[]) => xs.filter((t) => !tier || t.tier === tier).slice(0, limit);
  return (
    <div>
      {tiers.length > 1 && (
        <label className="text-sm text-mute" htmlFor={`${id}-tier`}>
          <span className="block">Tier</span>
          <select id={`${id}-tier`} className="input h-9 w-auto py-0" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">All tiers</option>
            {tiers.map((t) => <option key={t} value={t}>{TIER_LABEL[t] ?? t}</option>)}
          </select>
        </label>
      )}
      <Group title="Running now" items={f(data.running)} empty="No tournament is running right now." />
      <Group title="Upcoming" items={f(data.upcoming)} empty="No upcoming tournaments are stored yet." />
      <Group title="Recently finished" items={f(data.finished)} empty="No tournaments finished in the last 60 days are stored." />
    </div>
  );
}
