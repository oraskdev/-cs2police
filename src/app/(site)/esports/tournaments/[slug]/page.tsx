import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import { db } from "@/lib/db";
import { FollowButton } from "@/components/esports/FollowButton";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { detailTitle, pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { MatchList } from "@/components/esports/MatchList";
import { LocalTime } from "@/components/esports/LocalTime";
import { EsportsCredit } from "@/components/esports/Credit";
import { TIER_LABEL, tournamentDetail } from "@/lib/esports/data";
import { tournamentTitle } from "@/lib/esports/format";
import { matchLd, tournamentLd } from "@/lib/esports/ld";
import { readStatus } from "@/lib/esports/sync";

export const revalidate = 300;

const load = cache((slug: string) => tournamentDetail(slug).catch(() => null));
const EVENT_TYPE: Record<string, string> = { online: "Online", offline: "LAN (offline)", "online/offline": "Online and LAN" };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await load((await params).slug);
  if (!d) return { title: "Page not found", robots: { index: false, follow: false } };
  const title = tournamentTitle(d.t);
  const year = d.t.beginAt && !title.includes(String(d.t.beginAt.getUTCFullYear())) ? ` ${d.t.beginAt.getUTCFullYear()}` : "";
  const desc = `${title}${year}: CS2 tournament dates${d.t.tier ? `, ${TIER_LABEL[d.t.tier] ?? d.t.tier}` : ""}${d.t.prizepool ? ", prize pool" : ""}, teams, match schedule and results. Data from PandaScore.`;
  return pageMeta({ title: detailTitle(title, ": CS2 Schedule & Results", ": CS2 Results", " – CS2"), description: desc.slice(0, 160), path: `/esports/tournaments/${d.t.slug}`, noindex: !d.indexable });
}

export default async function TournamentPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await load((await params).slug);
  if (!d) notFound();
  const { t, matches, teams, winner } = d;
  const path = `/esports/tournaments/${t.slug}`;
  const title = tournamentTitle(t);
  const [status, more] = await Promise.all([
    readStatus("tournaments"),
    t.leagueName ? db.esportsTournament.findMany({
      where: { leagueName: t.leagueName, slug: { not: t.slug } }, take: 4,
      orderBy: [{ beginAt: "desc" }, { slug: "asc" }],
      select: { name: true, slug: true, leagueName: true, serieName: true },
    }).catch(() => []) : [],
  ]);
  const upcoming = matches.filter((m) => m.status === "not_started" || m.status === "running" || m.status === "postponed");
  const done = matches.filter((m) => m.status === "finished" || m.status === "canceled").reverse();
  const facts: [string, React.ReactNode][] = [
    ["Dates", <><LocalTime iso={t.beginAt?.toISOString() ?? null} mode="date" />{t.endAt && <> – <LocalTime iso={t.endAt.toISOString()} mode="date" /></>}</>],
    ...(t.tier ? [["Tier", TIER_LABEL[t.tier] ?? t.tier] as [string, React.ReactNode]] : []),
    ...(t.prizepool ? [["Prize pool", t.prizepool] as [string, React.ReactNode]] : []),
    ...(t.eventType && EVENT_TYPE[t.eventType] ? [["Format", EVENT_TYPE[t.eventType]] as [string, React.ReactNode]] : []),
    ...(t.region ? [["Region", t.region] as [string, React.ReactNode]] : []),
    ...(winner ? [["Winner", winner.href ? <Link href={winner.href} className="text-blue-2 underline underline-offset-4">{winner.name}</Link> : winner.name] as [string, React.ReactNode]] : []),
  ];
  const ld = [tournamentLd({ name: title, path, beginAt: t.beginAt, endAt: t.endAt, teams }), ...matches.slice(0, 20).map((m) => matchLd(m, { name: title, path }))].filter(Boolean);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Esports", href: "/esports" }, { name: "Tournaments", href: "/esports/tournaments" }, { name: t.name }]} />
      <header className="mt-5 flex max-w-3xl flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">CS2 tournament</p>
          <h1 className="mt-2 text-3xl font-bold md:text-[2.4rem]">{title}</h1>
        </div>
        <FollowButton kind="tournament" id={t.id} name={t.name} />
      </header>
      <PredictionLink />
      <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([k, v]) => (
          <div key={k} className="panel p-4"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">{k}</dt><dd className="mt-1 text-silver">{v}</dd></div>
        ))}
      </dl>
      {!d.indexable && <div className="mt-6"><Notice title="Limited data so far">The provider has not published teams or matches for this tournament yet. This page fills in automatically as fixtures are announced.</Notice></div>}

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Teams</h2>
        {teams.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {teams.map((x) => <li key={x.id}>{x.href ? <Link href={x.href} prefetch={false} className="badge hover:text-blue-2">{x.name}</Link> : <span className="badge">{x.name}</span>}</li>)}
          </ul>
        ) : <p className="mt-2 text-mute">Participating teams have not been published yet.</p>}
      </section>
      <section className="mt-8">
        <h2 className="text-2xl font-bold">Upcoming and live matches</h2>
        <div className="panel mt-3 px-4 py-1"><MatchList matches={upcoming} showTournament={false} empty="No upcoming matches are stored for this tournament." /></div>
      </section>
      <section className="mt-8">
        <h2 className="text-2xl font-bold">Results</h2>
        <div className="panel mt-3 px-4 py-1"><MatchList matches={done} showTournament={false} empty="No results are stored for this tournament yet." /></div>
      </section>
      {more.length > 0 && <nav aria-label="Related tournaments" className="mt-8">
        <h2 className="text-xl font-bold">More from {t.leagueName}</h2>
        <ul>{more.map((x) => <li key={x.slug}><Link prefetch={false} href={"/esports/tournaments/" + x.slug} className="inline-flex min-h-11 items-center text-blue-2 hover:underline">{tournamentTitle(x)}</Link></li>)}</ul>
      </nav>}
      <EsportsCredit status={status} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Esports", path: "/esports" }, { name: "Tournaments", path: "/esports/tournaments" }, { name: t.name, path }])} />
      {ld.map((x, i) => <JsonLd key={i} data={x} />)}
    </div>
  );
}
