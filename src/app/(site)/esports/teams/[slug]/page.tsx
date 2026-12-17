import { PredictionLink } from "@/components/predictions/PredictionLink";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { MatchList } from "@/components/esports/MatchList";
import { EsportsCredit } from "@/components/esports/Credit";
import { teamDetail } from "@/lib/esports/data";
import { matchLd } from "@/lib/esports/ld";
import { readStatus } from "@/lib/esports/sync";
import { FollowButton } from "@/components/esports/FollowButton";

export const revalidate = 300;

const load = cache((slug: string) => teamDetail(slug).catch(() => null));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await load((await params).slug);
  if (!d) return { title: "Page not found", robots: { index: false, follow: false } };
  const n = d.team.name;
  return pageMeta({
    title: `${n} CS2 Matches, Results & Roster`,
    description: `${n} in professional Counter-Strike 2: upcoming matches, recent results${d.players.length ? " and the current roster" : ""}, with times in your time zone. Data from PandaScore.`.slice(0, 160),
    path: `/esports/teams/${d.team.slug}`,
    noindex: !d.indexable,
  });
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await load((await params).slug);
  if (!d) notFound();
  const { team, players, upcoming, recent } = d;
  const path = `/esports/teams/${team.slug}`;
  const status = await readStatus("teams");
  const ld = [...upcoming, ...recent].slice(0, 20).map((m) => matchLd(m, m.tournament.slug && m.tournament.name ? { name: m.tournament.name, path: `/esports/tournaments/${m.tournament.slug}` } : undefined)).filter(Boolean);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Esports", href: "/esports" }, { name: team.name }]} />
      <header className="mt-5 flex max-w-3xl flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">CS2 team</p>
          <h1 className="mt-2 text-3xl font-bold md:text-[2.4rem]">{team.name}{team.acronym && team.acronym !== team.name ? <span className="ml-2 text-xl text-dim">({team.acronym})</span> : null}</h1>
          {team.location && <p className="mt-1 text-sm text-mute">Location: {team.location}</p>}
        </div>
        <FollowButton kind="team" id={team.id} name={team.name} />
      </header>
      <PredictionLink />
      {!d.indexable && <div className="mt-6"><Notice title="Limited data so far">No matches are stored for this team yet. This page fills in automatically when fixtures are published.</Notice></div>}

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Roster</h2>
        {players.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {players.map((p) => (
              <li key={p.id} className="panel p-3">
                <span className="font-semibold text-silver">{p.name}</span>
                {(p.firstName || p.lastName) && <span className="block text-sm text-mute">{[p.firstName, p.lastName].filter(Boolean).join(" ")}</span>}
                {(p.nationality || p.role) && <span className="block text-xs text-dim">{[p.nationality, p.role].filter(Boolean).join(" · ")}</span>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-mute">The data provider has not supplied a current roster for this team.</p>}
      </section>
      <section className="mt-8">
        <h2 className="text-2xl font-bold">Upcoming and live matches</h2>
        <div className="panel mt-3 px-4 py-1"><MatchList matches={upcoming} empty="No upcoming matches are stored for this team." /></div>
      </section>
      <section className="mt-8">
        <h2 className="text-2xl font-bold">Recent results</h2>
        <div className="panel mt-3 px-4 py-1"><MatchList matches={recent} empty="No results are stored for this team yet." /></div>
      </section>
      <EsportsCredit status={status} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Esports", path: "/esports" }, { name: team.name, path }])} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "SportsTeam", name: team.name, sport: "Counter-Strike 2", ...(players.length ? { athlete: players.map((p) => ({ "@type": "Person", name: p.name })) } : {}) }} />
      {ld.map((x, i) => <JsonLd key={i} data={x} />)}
    </div>
  );
}
