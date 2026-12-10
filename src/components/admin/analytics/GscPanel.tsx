import Link from "next/link";
import { GSC_CACHE_MS, GSC_RANGES, gscReport, pctChange, type Decline, type GscDays, type Opportunity, type Totals } from "@/lib/gsc";
import { Card, Empty, fmtDT } from "@/components/admin/ui";
import { LineChart, Note } from "./charts";

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const pos = (v: number) => (v ? v.toFixed(1) : "—");
const delta = (v: number | null, invert = false) => {
  if (v === null) return <span className="text-xs text-dim">new</span>;
  const good = invert ? v < 0 : v > 0;
  return <span className={`text-xs ${v === 0 ? "text-dim" : good ? "text-ok" : "text-danger"}`}>{v >= 0 ? "+" : ""}{(v * 100).toFixed(1)}% vs previous</span>;
};

function TotalsGrid({ cur, prev }: { cur: Totals; prev: Totals }) {
  const items: { label: string; value: string; d: React.ReactNode }[] = [
    { label: "Clicks", value: n(cur.clicks), d: delta(pctChange(cur.clicks, prev.clicks)) },
    { label: "Impressions", value: n(cur.impressions), d: delta(pctChange(cur.impressions, prev.impressions)) },
    { label: "CTR", value: pct(cur.ctr), d: delta(pctChange(cur.ctr, prev.ctr)) },
    // Lower position is better, so a falling number is shown as an improvement.
    { label: "Average position", value: pos(cur.position), d: prev.position ? delta(pctChange(cur.position, prev.position), true) : <span className="text-xs text-dim">—</span> },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((i) => <div key={i.label} className="rounded-lg border border-line p-3"><dt className="text-xs text-dim">{i.label}</dt><dd className="mono text-xl font-bold">{i.value}</dd><dd>{i.d}</dd></div>)}
    </dl>
  );
}

function RowsTable({ caption, head, rows, empty, link }: { caption: string; head: string; rows: Opportunity[]; empty: string; link?: boolean }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="table-wrap max-h-96 overflow-y-auto">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">{head}</th><th scope="col" className="text-right">Clicks</th><th scope="col" className="text-right">Impr.</th><th scope="col" className="text-right">CTR</th><th scope="col" className="text-right">Pos.</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><td className="max-w-[260px] break-words text-xs">{link && /^https?:\/\//.test(r.key) ? <a className="text-blue-2 hover:underline" href={r.key} target="_blank" rel="noopener noreferrer">{r.key}</a> : r.key}</td><td className="mono text-right">{n(r.clicks)}</td><td className="mono text-right">{n(r.impressions)}</td><td className="mono text-right">{pct(r.ctr)}</td><td className="mono text-right">{pos(r.position)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function DeclineTable({ rows }: { rows: Decline[] }) {
  if (!rows.length) return <Empty>No page with at least 5 clicks in the previous period lost clicks.</Empty>;
  return (
    <div className="table-wrap max-h-96 overflow-y-auto">
      <table className="table">
        <caption className="sr-only">Pages with fewer clicks than in the previous period</caption>
        <thead><tr><th scope="col">Page</th><th scope="col" className="text-right">Previous</th><th scope="col" className="text-right">Current</th><th scope="col" className="text-right">Change</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><td className="max-w-[260px] break-words text-xs">{r.key}</td><td className="mono text-right">{n(r.prevClicks)}</td><td className="mono text-right">{n(r.curClicks)}</td><td className="mono text-right">{(r.change * 100).toFixed(0)}%</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Google Search Console section of /admin/seo. Server component; all API access goes through src/lib/gsc.ts. */
export async function GscPanel({ days, hrefFor }: { days: GscDays; hrefFor: (d: GscDays) => string }) {
  const r = await gscReport(days);
  const picker = (
    <nav aria-label="Search Console date range" className="flex flex-wrap gap-2">
      {GSC_RANGES.map((d) => <Link prefetch={false} key={d} href={hrefFor(d)} aria-current={d === days ? "true" : undefined} className={`btn btn-sm ${d === days ? "btn-primary" : "btn-ghost"}`}>{d} days</Link>)}
    </nav>
  );
  if (r.state !== "ok") {
    const badge = r.state === "error" ? <span className="badge badge-danger">Error{r.status ? ` · HTTP ${r.status}` : ""}</span> : r.state === "disabled" ? <span className="badge badge-warn">Switched off</span> : <span className="badge badge-warn">Not configured</span>;
    return (
      <Card title="Google Search Console" actions={<Link prefetch={false} className="text-xs font-semibold text-blue-2" href="/admin/integrations">Integration status →</Link>}>
        <p>{badge}</p>
        <p className="mt-2 text-sm text-mute">{r.detail}</p>
        <Note>Nothing is shown when the API is not available — no numbers are estimated. {r.state === "error" && r.status === 403 ? "HTTP 403 usually means the service account has not been added as a user of this property in Search Console." : ""}</Note>
      </Card>
    );
  }
  const prelim = new Set(r.preliminary);
  const o = r.opportunities;
  return (
    <Card title="Google Search Console" actions={picker}>
      <p className="text-sm text-mute">
        Property <span className="mono">{r.property}</span> · {r.periods.cur.start} → {r.periods.cur.end} compared with {r.periods.prev.start} → {r.periods.prev.end} (UTC dates, web search).
      </p>
      <p className="mt-1 text-xs text-dim">
        <span className="badge badge-blue mr-1">dataState: all</span> includes preliminary (not yet finalized) data.
        {r.preliminary.length > 0 && <> <span className="badge badge-warn mx-1">preliminary</span> {r.preliminary.join(", ")} — these days can still change.</>}
      </p>
      <div className="mt-3"><TotalsGrid cur={r.totals.cur} prev={r.totals.prev} /></div>
      {r.totals.curFinal && (
        <p className="mt-2 text-xs text-dim"><span className="badge mr-1">dataState: final</span> finalized days only: {n(r.totals.curFinal.clicks)} clicks, {n(r.totals.curFinal.impressions)} impressions, CTR {pct(r.totals.curFinal.ctr)}, position {pos(r.totals.curFinal.position)}.</p>
      )}

      <div className="mt-4">
        <h3 className="mb-2 text-sm font-semibold">Clicks by day</h3>
        <LineChart title="Search Console clicks by day" labels={r.trend.map((t) => (prelim.has(t.date) ? `${t.date} (preliminary)` : t.date))} current={r.trend.map((t) => t.clicks)} previous={r.trendPrev.map((t) => t.clicks)} prevLabels={r.trendPrev.map((t) => t.date)} />
        <h3 className="mb-2 mt-4 text-sm font-semibold">Impressions by day</h3>
        <LineChart title="Search Console impressions by day" labels={r.trend.map((t) => (prelim.has(t.date) ? `${t.date} (preliminary)` : t.date))} current={r.trend.map((t) => t.impressions)} previous={r.trendPrev.map((t) => t.impressions)} prevLabels={r.trendPrev.map((t) => t.date)} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Top queries</h3><RowsTable caption="Top queries" head="Query" rows={r.top.queries} empty="No query rows for this period." /></div>
        <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Top pages</h3><RowsTable caption="Top pages" head="Page" rows={r.top.pages} empty="No page rows for this period." link /></div>
        <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Countries</h3><RowsTable caption="Countries" head="Country (ISO 3166-1 alpha-3)" rows={r.top.countries} empty="No country rows for this period." /></div>
        <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Devices</h3><RowsTable caption="Devices" head="Device" rows={r.top.devices} empty="No device rows for this period." /></div>
      </div>

      <h3 className="mb-2 mt-6 text-base font-semibold">Opportunities</h3>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="min-w-0"><h4 className="mb-2 text-sm font-semibold">High impressions, low CTR</h4><RowsTable caption="Queries with at least 100 impressions and CTR under 2%" head="Query" rows={o.lowCtr} empty="No query has 100+ impressions with a CTR under 2%." /><Note>At least 100 impressions and CTR under 2%. The title or description may not match what searchers expect.</Note></div>
        <div className="min-w-0"><h4 className="mb-2 text-sm font-semibold">Queries at positions 11–30</h4><RowsTable caption="Queries with average position 11 to 30" head="Query" rows={o.striking} empty="No query has an average position between 11 and 30." /><Note>Average position (rounded) 11–30, by impressions: pages 2–3 of results.</Note></div>
        <div className="min-w-0"><h4 className="mb-2 text-sm font-semibold">Pages with declining clicks</h4><DeclineTable rows={o.declining} /><Note>Pages with at least 5 clicks in the previous period that got fewer clicks now.</Note></div>
        <div className="min-w-0"><h4 className="mb-2 text-sm font-semibold">New queries</h4><RowsTable caption="Queries present now but absent in the previous period" head="Query" rows={o.newQueries} empty="No new queries compared with the previous period." /><Note>Present in this period’s top 1,000 query rows and absent from the previous period’s top 1,000. Search Console omits rare (anonymized) queries.</Note></div>
      </div>

      {r.warnings.length > 0 && <ul className="mt-4 grid gap-1">{r.warnings.map((w) => <li key={w} role="status" className="text-xs text-warn">{w}</li>)}</ul>}
      <Note>
        Read-only data from the Search Console API. Oldest cached response used: {fmtDT(r.oldestFetch)}; responses are cached for {GSC_CACHE_MS / 3600_000} hours ({r.calls.live} live call{r.calls.live === 1 ? "" : "s"} on this view, limit {r.calls.max}). These are Google’s reported search clicks and impressions — not site visits, not index coverage, and connecting the API has no effect on rankings.
      </Note>
    </Card>
  );
}
