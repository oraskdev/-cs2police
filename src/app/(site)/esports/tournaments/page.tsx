import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { TournamentCalendar } from "@/components/esports/TournamentCalendar";
import { EsportsCredit, EMPTY_SCHEDULE } from "@/components/esports/Credit";
import { db } from "@/lib/db";
import { calendarData } from "@/lib/esports/data";

export const dynamic = "force-dynamic";

const TITLE = "CS2 Tournament Calendar: Running, Upcoming & Recent Events";
const DESC = "Calendar of professional Counter-Strike 2 tournaments: what is running, what starts next and recent winners, with tier, dates and prize pool when known.";

export async function generateMetadata(): Promise<Metadata> {
  const any = (await db.esportsTournament.count().catch(() => 0)) > 0;
  return pageMeta({ title: TITLE, description: DESC, path: "/esports/tournaments", noindex: !any });
}

export default async function TournamentsPage() {
  const d = await calendarData().catch(() => null);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Esports", href: "/esports" }, { name: "Tournaments" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Professional CS2</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 tournament calendar</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Professional Counter-Strike 2 tournaments that are running now, starting in the next six months or finished in the last 60 days. Dates are shown in your own time zone. Tier and prize pool are listed only when the data provider supplies them.</p>
        <p className="mt-3 text-sm"><Link href="/esports" className="text-blue-2 underline underline-offset-4">Match schedule and results</Link></p>
      </header>
      <PredictionLink />
      <div className="mt-6">
        {!d || !d.hasAnyData
          ? <p role="status" data-testid="esports-empty" className="panel p-6 text-mute">{EMPTY_SCHEDULE}</p>
          : <TournamentCalendar data={d} />}
      </div>
      <EsportsCredit status={d?.status} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Esports", path: "/esports" }, { name: "Tournaments", path: "/esports/tournaments" }])} />
    </div>
  );
}
