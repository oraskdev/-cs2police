import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { favoriteCounts } from "@/lib/favorites";
import { getTool } from "@/tools/registry";
import { getMap } from "@/content/maps";
import { CATEGORY_LABEL, type ToolCategory } from "@/tools/types";
import { SIMULATION_CLICK_EVENT, TRACKED_LOOKUP_EVENT } from "@/lib/steam/tracked-profile";
import {
  REALTIME_WINDOW_MIN, SESSION_GAP_MIN, breakdown, checkoutFunnel, dailySeries, errorsByKind, fmtDelta, fmtPct, localDate, parseRange, pctChange, rangeQuery,
  realtimeVisitors, registrationsSeries, demoFunnel, previousDemoReviews, reportFunnel, summary, toolUsage, topSearches, type Dimension, type Table,
} from "@/lib/admin/analytics";
import { Card, Empty, Kpi, PageHead } from "@/components/admin/ui";
import { RangeBar } from "@/components/admin/analytics/RangeBar";
import { RealtimeVisitors } from "@/components/admin/analytics/Realtime";
import { BarTable, FunnelTable, LineChart, Note, type BarRow } from "@/components/admin/analytics/charts";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("analytics.read");
  const r = parseRange(await searchParams);
  const q = rangeQuery(r);
  const d = (dim: Dimension) => `/admin/analytics/${encodeURIComponent(dim)}${q}`;
  const now = new Date();
  const prevFrom = localDate(r.prev.start, r.tz);
  const top = (dim: Dimension) => breakdown(dim, r.cur, r, 1, 8);

  const [rt, cur, prev, series, prevSeries, regs, prevRegs, pages, referrers, utm, landing, devices, locales, countries, tools, demos, priorReviews, report, checkout, searches, errKinds, notFound, reportClicks, featuredLookups, noResultSearches, favTools, favOther] = await Promise.all([
    realtimeVisitors(r, now).catch(() => null),
    summary(r.cur, r),
    r.compare ? summary(r.prev, r) : null,
    dailySeries(r.cur, r, r.from, r.days),
    r.compare ? dailySeries(r.prev, r, prevFrom, r.days) : null,
    registrationsSeries(r.cur, r, r.from, r.days),
    r.compare ? registrationsSeries(r.prev, r, prevFrom, r.days) : null,
    top("pages"), top("referrers"), top("utm"), top("landing"), top("devices"), top("locales"), top("countries"),
    toolUsage(r.cur, r),
    demoFunnel(r.cur, r), previousDemoReviews(r.prev, r),
    reportFunnel(r.cur, r),
    checkoutFunnel(r.cur),
    topSearches(r.cur, r),
    errorsByKind(r.cur),
    breakdown("404s", r.cur, r, 1, 8),
    db.event.count({ where: { name: SIMULATION_CLICK_EVENT, ts: { gte: r.cur.start, lt: r.cur.end } } }).catch(() => null),
    db.event.count({ where: { name: TRACKED_LOOKUP_EVENT, ts: { gte: r.cur.start, lt: r.cur.end } } }).catch(() => null),
    topSearches(r.cur, r, true),
    favoriteCounts("tool", 15).catch(() => null),
    Promise.all([favoriteCounts("map", 10), favoriteCounts("category", 10)]).then(([m, c]) => [...m, ...c]).catch(() => null),
  ]);
  const favLabel = (f: { kind: string; ref: string }) =>
    f.kind === "tool" ? getTool(f.ref)?.name ?? f.ref : f.kind === "map" ? `${getMap(f.ref)?.name ?? f.ref} (map)` : `${CATEGORY_LABEL[f.ref as ToolCategory] ?? f.ref} (category)`;

  const delta = (c: number, p: number | undefined) => (r.compare && p !== undefined ? fmtDelta(pctChange(c, p)) : undefined);
  const signups = regs.reduce((a, b) => a + b.n, 0);
  const prevSignups = prevRegs?.reduce((a, b) => a + b.n, 0);
  const completions = tools.reduce((a, t) => a + t.completions, 0);
  const errors = errKinds.reduce((a, e) => a + e.n, 0);
  const notFoundHits = errKinds.find((e) => e.kind === "404")?.n ?? 0;
  const bars = (t: Table, value = "views"): BarRow[] => t.rows.map((x) => ({ label: String(x.key), value: Number(x[value]), sub: value === "views" ? `${Number(x.visitors).toLocaleString("en-US")} visitors` : undefined }));
  const labels = series.map((s) => s.day);
  const prevLabels = prevSeries?.map((s) => s.day);
  const usedTools = tools.filter((t) => t.views > 0 || t.completions > 0).slice(0, 10);
  const rtFlags = [r.includeBots ? "bots=1" : "", r.includeStaff ? "staff=1" : ""].filter(Boolean).join("&");
  const rtQuery = rtFlags ? `?${rtFlags}` : "";
  const more = (dim: Dimension) => <Link className="text-xs font-semibold text-blue-2" href={d(dim)}>View all →</Link>;

  return (
    <>
      <PageHead title="Growth & analytics" lead="First-party, cookieless measurement from our own PageView and Event tables. No third-party analytics. Every card links to the underlying breakdown." />
      <RangeBar r={r} action="/admin/analytics" />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RealtimeVisitors initial={rt} initialAt={now.toISOString()} windowMin={REALTIME_WINDOW_MIN} query={rtQuery} href={`/admin/analytics/pages${rangeQuery({ ...r, preset: "today" })}`} />
        <Kpi label="Page views" value={cur.pageviews} href={d("pages")} sub={delta(cur.pageviews, prev?.pageviews)} />
        <Kpi label="Unique visitors (as measured)" value={cur.visitors} href={d("landing")} sub={delta(cur.visitors, prev?.visitors) ?? "Per-day uniques, summed"} />
        <Kpi label="Sessions" value={cur.sessions} approx href={d("landing")} sub={delta(cur.sessions, prev?.sessions) ?? `Approximation: ${SESSION_GAP_MIN}-min gap`} />
        <Kpi label="Registrations" value={signups} href={`/admin/growth${q}`} sub={delta(signups, prevSignups)} />
        <Kpi label="Tool completions" value={completions} href={d("tools")} sub="tool_complete events" />
        <Kpi label="Logged errors" value={errors} href={d("errors")} sub="All kinds in the error log" />
        <Kpi label="404 hits" value={notFoundHits} href={d("404s")} sub="Error log kind 404" />
      </div>
      <Note>
        Unique visitors are counted from anonymous hashes that rotate every UTC day, so uniques are per-day and summed over the range — a person returning on another day counts again.
        Sessions are an approximation: a visitor’s page views separated by more than {SESSION_GAP_MIN} minutes start a new session.
        Events have no bot/staff flag: bots are dropped at ingestion and staff are excluded by matching the visitor hash against staff page views.
      </Note>

      <section id="reporting-activity" className="mt-5 scroll-mt-6">
        <Card title="Reporting activity">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-sm text-mute">Legacy simulation clicks</dt><dd className="mono mt-1 text-2xl font-bold">{reportClicks === null ? "Unavailable" : reportClicks.toLocaleString("en-US")}</dd></div>
            <div><dt className="text-sm text-mute">ChutmarikaIL lookups</dt><dd className="mono mt-1 text-2xl font-bold">{featuredLookups === null ? "Unavailable" : featuredLookups.toLocaleString("en-US")}</dd></div>
          </dl>
          <Note>Selected date range. Counts measured clicks and successful explicit website lookup requests, not unique people or Steam submissions. Privacy opt-outs and bots are excluded at ingestion; staff may be included in these two raw aggregate counters. No searcher identities are stored for the featured profile metric.</Note>
        </Card>
      </section>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <Card title="Page views per day"><LineChart title="Page views per day" labels={labels} current={series.map((s) => s.pageviews)} previous={prevSeries?.map((s) => s.pageviews)} prevLabels={prevLabels} /></Card>
        <Card title="Visitors per day"><LineChart title="Visitors per day" labels={labels} current={series.map((s) => s.visitors)} previous={prevSeries?.map((s) => s.visitors)} prevLabels={prevLabels} /></Card>
        <Card title="User registrations per day" actions={<Link className="text-xs font-semibold text-blue-2" href={`/admin/growth${q}`}>Channels →</Link>}>
          <LineChart title="Registrations per day" labels={labels} current={regs.map((s) => s.n)} previous={prevRegs?.map((s) => s.n)} prevLabels={prevLabels} />
        </Card>
        <Card title="Performance">
          <Empty>No field data — see Lighthouse lab reports in /artifacts.</Empty>
          <Note>Real-user performance (Core Web Vitals) is not collected by the first-party tracker, so no numbers are shown here.</Note>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Top pages" actions={more("pages")}><BarTable caption="Top pages by page views" rows={bars(pages)} labelHead="Path" valueHead="Views" empty="No page views recorded in this period." /></Card>
        <Card title="Landing pages" actions={more("landing")}><BarTable caption="Landing pages by entries" rows={bars(landing, "entries")} labelHead="Path" valueHead="Entries" empty="No page views recorded in this period." /><Note>First page a visitor hash viewed on each day.</Note></Card>
        <Card title="Referrers" actions={more("referrers")}><BarTable caption="Referrers by page views" rows={bars(referrers)} labelHead="Host" valueHead="Views" empty="No page views recorded in this period." /><Note>“(none)” = no referrer: direct visits, apps, and most AI assistants.</Note></Card>
        <Card title="UTM source / medium / campaign" actions={more("utm")}>
          <BarTable caption="UTM-tagged traffic" rows={utm.rows.map((x) => ({ label: `${x.source} / ${x.medium} / ${x.campaign}`, value: Number(x.views), sub: `${Number(x.visitors).toLocaleString("en-US")} visitors` }))} labelHead="Source / medium / campaign" valueHead="Views" empty="No UTM-tagged visits in this period." />
        </Card>
        <Card title="Devices" actions={more("devices")}><BarTable caption="Devices by page views" rows={bars(devices)} labelHead="Device" valueHead="Views" empty="No page views recorded in this period." /></Card>
        <Card title="Locales" actions={more("locales")}><BarTable caption="Browser locales by page views" rows={bars(locales)} labelHead="Locale" valueHead="Views" empty="No page views recorded in this period." /></Card>
        <Card title="Countries" actions={more("countries")}>
          {countries.unavailable ? <Empty>Unavailable — no page view in this period carried a trusted country header.</Empty> : <BarTable caption="Countries by page views" rows={bars(countries)} labelHead="Country" valueHead="Views" empty="No page views recorded in this period." />}
          <Note>Coarse 2-letter country from a trusted edge header only; never derived from IP addresses we store (we store none).</Note>
        </Card>
        <Card title="Top internal searches">
          {searches.length === 0 ? <Empty>No internal searches recorded in this period.</Empty> : (
            <BarTable caption="Top internal searches" rows={searches.map((s) => ({ label: s.q, value: s.n, sub: s.noResults ? `${s.noResults} with no results` : undefined }))} labelHead="Query" valueHead="Searches" empty="" />
          )}
          <Note>Universal search (site_search) and the tools-directory filter. Queries are stored lowercase and cut to 60 characters, with the result count only — never who searched.</Note>
        </Card>
        <Card title="No-result searches">
          {noResultSearches.length === 0 ? <Empty>No searches without results in this period.</Empty> : (
            <BarTable caption="Searches that returned no results" rows={noResultSearches.map((s) => ({ label: s.q, value: s.noResults, sub: `${s.n} searches in total` }))} labelHead="Query" valueHead="No-result searches" empty="" />
          )}
          <Note>Content or synonym gaps: what visitors looked for and did not find.</Note>
        </Card>
        <Card title="Favorites per tool">
          {favTools === null ? <Empty>Unavailable — favorites could not be read.</Empty> : (
            <BarTable caption="Number of accounts that favorited each tool" rows={favTools.map((f) => ({ label: favLabel(f), value: f.n }))} labelHead="Tool" valueHead="Accounts" empty="No tool has been favorited by a signed-in account yet." />
          )}
          <Note>All-time count of signed-in accounts that starred each tool. Aggregate only; which account favorited what is never shown. Anonymous favorites stay in visitors’ browsers and are not counted.</Note>
        </Card>
        <Card title="Favorite maps & categories">
          {favOther === null ? <Empty>Unavailable — favorites could not be read.</Empty> : (
            <BarTable caption="Number of accounts that favorited each map or tool category" rows={favOther.sort((a, b) => b.n - a.n).map((f) => ({ label: favLabel(f), value: f.n }))} labelHead="Map / category" valueHead="Accounts" empty="No map or category has been favorited by a signed-in account yet." />
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4">
        <Card title="Tool usage & completion" actions={more("tools")}>
          {usedTools.length === 0 ? <Empty>No tool page views or completions recorded in this period.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Tool usage: page views, completions and completion rate</caption>
                <thead><tr><th scope="col">Tool</th><th scope="col" className="text-right">Page views</th><th scope="col" className="text-right">Completions</th><th scope="col" className="text-right">Completion rate</th></tr></thead>
                <tbody>{usedTools.map((t) => <tr key={t.slug}><td>{t.name}<span className="mono block text-xs text-dim">/{t.slug}</span></td><td className="mono text-right">{t.views.toLocaleString("en-US")}</td><td className="mono text-right">{t.completions.toLocaleString("en-US")}</td><td className="mono text-right">{fmtPct(t.rate)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <Note>Completion rate = tool_complete events ÷ page views of the tool page. “—” means no page views (rate unavailable), not 0%. A rate can exceed 100% when a visitor completes a tool several times on one view.</Note>
        </Card>
        <Card title="Free demo engagement"><FunnelTable caption="Demo checker" rows={demos} /><Note>Independent visitor totals. {priorReviews > 0 ? <>Private analysis opens {fmtDelta(pctChange(demos[2].count,priorReviews))}. The 3× target is {3*priorReviews}.</> : "No previous review baseline yet."} A handoff does not confirm submission.</Note></Card>
        <Card title="Report funnel"><FunnelTable caption="Report funnel" rows={report} /><Note>Steps are independent totals. Cases and payments include all sources. Steam does not confirm submissions to us.</Note></Card>
        <Card title="Checkout funnel" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/finance/orders">Orders →</Link>}><FunnelTable caption="Checkout funnel" rows={checkout} /><Note>Cohort of orders created in the period.</Note></Card>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="API & server errors by kind" actions={more("errors")}><BarTable caption="Errors by kind" rows={errKinds.map((e) => ({ label: e.kind, value: e.n }))} labelHead="Kind" valueHead="Count" empty="No errors logged in this period." /><Note>Error log entries are kept for 60 days.</Note></Card>
          <Card title="404 paths" actions={more("404s")}><BarTable caption="404 paths" rows={notFound.rows.map((x) => ({ label: String(x.key), value: Number(x.hits) }))} labelHead="Path" valueHead="Hits" empty="No 404s recorded in the error log for this period." /></Card>
        </div>
      </div>
    </>
  );
}
