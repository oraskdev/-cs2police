import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs, Stat, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { db } from "@/lib/db";
import { playerHistory } from "@/lib/metrics";

export const revalidate = 900;
export const metadata = pageMeta({ title: "CS2Police Research: Aggregate Data & Methodology", description: "Original aggregate statistics measured by CS2Police: sampled CS2 player counts and anonymous, thresholded usage figures. No individual accounts, ever.", path: "/research" });

/** Aggregates are only published above this threshold so no figure can describe a handful of people. */
const MIN_N = 50;
const nf = new Intl.NumberFormat("en-US");

// Keep one slow aggregate from taking the entire research page offline.
async function bounded<T>(query: PromiseLike<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      query,
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 3000); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function Research() {
  const [hist, groups] = await Promise.all([
    bounded(playerHistory(24 * 7)),
    bounded(db.case.groupBy({ by: ["reason"], _count: true })),
  ]);
  const reasons = groups ?? [];
  const total = reasons.reduce((sum, group) => sum + group._count, 0);
  const vals = (hist ?? []).map((h) => h.value).filter(Number.isFinite);
  const enoughCases = total >= MIN_N;
  const label: Record<string, string> = { aim_hacking: "Aim hacking", wall_hacking: "Wall hacking", other_hacking: "Other hacking", griefing: "Griefing", abusive_comms: "Abusive communications or profile" };
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Research" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Original data</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Research and aggregate statistics</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Figures on this page are measured by CS2Police itself and published only in aggregate. We never publish lists of accounts, and nothing here identifies or accuses any player.</p>
      </header>

      <section className="mt-10" aria-labelledby="r-players">
        <h2 id="r-players" className="text-2xl font-bold">CS2 concurrent players — last 7 days of our samples</h2>
        {!hist ? <p className="mt-4 text-mute">Player samples are temporarily unavailable. Please try again later.</p> : vals.length >= 12 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Samples" value={nf.format(vals.length)} sub="One sample roughly every 5–10 minutes" />
            <Stat label="Lowest sample" value={nf.format(Math.min(...vals))} />
            <Stat label="Highest sample" value={nf.format(Math.max(...vals))} />
            <Stat label="Mean of samples" value={nf.format(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length))} />
          </div>
        ) : (
          <p className="panel mt-4 p-5 text-mute">Not enough samples yet ({vals.length} collected). Statistics appear once at least 12 samples exist.</p>
        )}
        <p className="mt-3 text-sm text-dim">Method: Steam Web API GetNumberOfCurrentPlayers for app 730, sampled by our worker. Gaps in sampling are not interpolated. See the <Link href="/cs2-player-count" className="text-blue-2 underline underline-offset-2">live player count</Link>.</p>
      </section>

      <section className="mt-12" aria-labelledby="r-reasons">
        <h2 id="r-reasons" className="text-2xl font-bold">What players prepare reports about</h2>
        {groups === null ? <p className="mt-4 text-mute">Case statistics are temporarily unavailable. Please try again later.</p> : enoughCases ? (
          <div className="table-wrap mt-4 max-w-xl">
            <table className="table">
              <caption className="sr-only">Share of prepared cases by reason category</caption>
              <thead><tr><th scope="col">Reason selected</th><th scope="col">Share of prepared cases</th></tr></thead>
              <tbody>{reasons.filter((r) => r._count >= 10).map((r) => <tr key={r.reason}><td>{label[r.reason] ?? r.reason}</td><td className="mono">{((r._count / total) * 100).toFixed(1)}%</td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <p className="panel mt-4 p-5 text-mute">Not published yet. This breakdown appears only once at least {MIN_N} cases have been prepared, and categories with fewer than 10 cases are suppressed.</p>
        )}
        <p className="mt-3 text-sm text-dim">Method: counts of the category users selected when preparing a private case on CS2Police. This describes what our users report, not how much cheating exists, and says nothing about any individual account.</p>
      </section>

      <div className="mt-10 max-w-3xl"><Notice title="Aggregation rules">Minimum group size {MIN_N}; small categories suppressed; no per-account, per-region-small-group or per-match data; no ban “leaderboards”.</Notice></div>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Research", path: "/research" }])} />
    </div>
  );
}
