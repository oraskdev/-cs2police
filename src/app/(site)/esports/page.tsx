import regions from "@/lib/esports/regions.json";
import { regionPath } from "@/components/esports/RegionalSchedule";
import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { MatchList } from "@/components/esports/MatchList";
import { EsportsCredit, EMPTY_SCHEDULE } from "@/components/esports/Credit";
import { db } from "@/lib/db";
import { hubData } from "@/lib/esports/data";
import { matchLd } from "@/lib/esports/ld";

// Reads only the cached rows (refreshed every 30 minutes by the worker); never calls the provider.
export const dynamic = "force-dynamic";

const TITLE = "CS2 Esports Schedule: Live Matches, Upcoming & Results";
const DESC = "Professional Counter-Strike 2 matches: what is live now, what is coming up and recent results, with times in your own time zone. Data from PandaScore.";

export async function generateMetadata(): Promise<Metadata> {
  // An empty schedule is a thin page: it stays out of search until real fixtures are stored.
  const any = (await db.esportsMatch.count().catch(() => 0)) > 0;
  return pageMeta({ title: TITLE, description: DESC, path: "/esports", noindex: !any });
}

export default async function EsportsHub() {
  const d = await hubData().catch(() => null);
  const ld = d ? [...d.live, ...d.upcoming.slice(0, 15)].map((m) => matchLd(m, m.tournament.slug && m.tournament.name ? { name: m.tournament.name, path: `/esports/tournaments/${m.tournament.slug}` } : undefined)).filter(Boolean) : [];
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Esports" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Professional CS2</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 esports schedule and results</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Professional Counter-Strike 2 matches in one place: live now, the next three weeks and the last seven days of results. Times are shown in your own time zone. Official broadcast links appear only where the data provider marks a stream as official.</p>
        <p className="mt-3 flex flex-wrap gap-3 text-sm"><Link href="/cs2-predictions" className="text-blue-2 underline underline-offset-4">Free CS2 match predictions</Link><Link href="/esports/tournaments" className="text-blue-2 underline underline-offset-4">Tournament calendar</Link><Link href="/dashboard?tab=notifications" className="text-blue-2 underline underline-offset-4">Match reminders for teams you follow</Link></p>
      </header>
      <nav className="mt-4 flex flex-wrap gap-3 text-sm" aria-label="Match times by country">{regions.map((r) => <Link key={r.slug} href={regionPath(r)} lang={r.locale} hrefLang={r.locale} className="text-blue-2 underline">{r.name}</Link>)}</nav>

      {!d || !d.hasAnyData ? (
        <p role="status" data-testid="esports-empty" className="panel mt-8 p-6 text-mute">{EMPTY_SCHEDULE}</p>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="live-h">
            <h2 id="live-h" className="text-2xl font-bold">Live now</h2>
            <div className="panel mt-3 px-4 py-1"><MatchList matches={d.live} myTeams empty="No professional match is marked live right now." /></div>
          </section>
          <section className="mt-8" aria-labelledby="up-h">
            <h2 id="up-h" className="text-2xl font-bold">Upcoming matches</h2>
            <div className="panel mt-3 px-4 py-3"><MatchList matches={d.upcoming} filters myTeams empty="No upcoming matches are scheduled in the next three weeks yet." /></div>
          </section>
          <section className="mt-8" aria-labelledby="res-h">
            <h2 id="res-h" className="text-2xl font-bold">Recent results</h2>
            <div className="panel mt-3 px-4 py-3"><MatchList matches={d.recent} filters myTeams empty="No results from the last seven days are stored yet." /></div>
          </section>
        </>
      )}

      <section className="prose-cs mt-10 max-w-3xl">
        <h2>How this schedule works</h2>
        <p>Fixtures, results, tournaments and team rosters come from PandaScore, a licensed esports data provider. A background job refreshes matches every 30 minutes and tournaments and teams every six hours, and the pages read only that stored copy. A refresh that fails or comes back empty never replaces what is already shown.</p>
        <p>Scores are series scores (maps won). We do not show round-by-round or player statistics during a match. Start times are the organiser’s schedule and often slip when an earlier match runs long.</p>
      </section>
      <EsportsCredit status={d?.status} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Esports", path: "/esports" }])} />
      {ld.map((x, i) => <JsonLd key={i} data={x} />)}
    </div>
  );
}
