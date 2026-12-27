import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { latestDailySearch } from "@/lib/admin/daily-search";
import { getGscReport, gscSiteUrl, lastSubmit, type GscReport } from "@/lib/admin/gsc";
import type { GscRow, OpportunityKind } from "@/lib/admin/gsc-core";
import { Card, Empty, PageHead, fmtDT } from "@/components/admin/ui";
import { LineChart, Note } from "@/components/admin/analytics/charts";
import { ResultAction } from "@/components/admin/finance/ResultAction";

export const metadata = { title: "Search Console" };

const n = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const signed = (v: number, digits: number, suffix = "") => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(digits)}${suffix}`;

const KIND: Record<OpportunityKind, { label: string; badge: string }> = {
  striking: { label: "Striking distance", badge: "badge-blue" },
  low_ctr: { label: "Low CTR for position", badge: "badge-warn" },
  decay: { label: "Decaying page", badge: "badge-danger" },
  cannibal: { label: "Cannibalization", badge: "badge" },
};

function path(u: string) {
  try { const x = new URL(u); return x.pathname + x.search; } catch { return u; }
}

function Delta({ value, good }: { value: string | null; good: boolean | null }) {
  if (value === null) return <p className="mt-1 text-xs text-dim">No previous data</p>;
  return <p className={`mono mt-1 text-xs ${good === null ? "text-dim" : good ? "text-ok" : "text-danger"}`}>{value} vs previous 28 days</p>;
}

function Kpis({ r }: { r: GscReport }) {
  const t = r.totals, d = r.deltas;
  const cards: { label: string; value: string; delta: string | null; good: boolean | null }[] = [
    { label: "Clicks", value: t ? n(t.clicks) : "No data", delta: d.clicks === null ? null : signed(d.clicks * 100, 1, "%"), good: d.clicks === null || d.clicks === 0 ? null : d.clicks > 0 },
    { label: "Impressions", value: t ? n(t.impressions) : "No data", delta: d.impressions === null ? null : signed(d.impressions * 100, 1, "%"), good: d.impressions === null || d.impressions === 0 ? null : d.impressions > 0 },
    { label: "CTR", value: t ? pct(t.ctr) : "No data", delta: d.ctr === null ? null : signed(d.ctr * 100, 2, " pp"), good: d.ctr === null || d.ctr === 0 ? null : d.ctr > 0 },
    { label: "Average position", value: t ? t.position.toFixed(1) : "No data", delta: d.position === null ? null : signed(d.position, 1), good: d.position === null || d.position === 0 ? null : d.position < 0 },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="panel p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-dim">{c.label}</p>
          <p className="mono mt-1 text-2xl font-bold text-silver">{c.value}</p>
          <Delta value={c.delta} good={c.good} />
        </div>
      ))}
    </div>
  );
}

function Rows({ title, rows, head }: { title: string; rows: GscRow[]; head: string }) {
  return (
    <Card title={title}>
      {!rows.length ? <Empty>No rows returned for this period.</Empty> : (
        <div className="table-wrap max-h-[28rem] overflow-y-auto">
          <table className="table">
            <caption className="sr-only">{title}</caption>
            <thead><tr><th scope="col">{head}</th><th scope="col" className="text-right">Clicks</th><th scope="col" className="text-right">Impressions</th><th scope="col" className="text-right">CTR</th><th scope="col" className="text-right">Position</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td className="max-w-xs break-all text-xs">{head === "Page" ? path(r.keys?.[0] ?? "—") : r.keys?.[0] ?? "—"}</td><td className="mono text-right">{n(r.clicks)}</td><td className="mono text-right">{n(r.impressions)}</td><td className="mono text-right">{pct(r.ctr)}</td><td className="mono text-right">{r.position.toFixed(1)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default async function SearchConsolePage() {
  const { user } = await adminPage("analytics.read");
  const [res, last, digest] = await Promise.all([getGscReport(), lastSubmit(), latestDailySearch()]);
  const canSubmit = can(user.role, "jobs.manage");
  const blocked = !canSubmit ? "Requires the jobs.manage permission (Admin or Owner)." : res.state === "not_configured" ? "Search Console is not configured." : undefined;

  return (
    <>
      <PageHead
        title="Search Console"
        lead="Google Search performance for the 28 days up to yesterday (the last two or three days are preliminary and can still change), turned into prioritized, data-driven SEO actions. Our sitemaps are resubmitted to Google automatically once a day."
        actions={<ResultAction label="Resubmit sitemaps" url="/api/admin/seo/gsc-sitemaps" confirm="Submit our current sitemap index to Google Search Console now?" small disabled={!!blocked} disabledReason={blocked} />}
      />

      {digest?.comparison && <Card title="Search visibility · matched weekdays">
        {digest.comparison.alerts.length > 0 && <div role="alert" className="mb-3 rounded-lg border border-red-400/40 p-3 text-red-200">
          <strong>{digest.comparison.alerts.join(" · ")}</strong>
          <p>Check affected pages and queries, then review Manual Actions and Security Issues in Search Console.</p>
        </div>}
        {[digest.comparison.current, digest.comparison.previous].map(w => <p key={w.start} className="text-sm">
          {w.start} – {w.end} · {n(w.impressions)} impressions · {n(w.clicks)} clicks · avg. position {w.position?.toFixed(1) ?? "—"}
        </p>)}
        <p className="mt-2 text-sm text-mute">Finalized Google data, Pacific time. Average position depends on which searches still show the site.</p>
      </Card>}
      {digest?.comparison && <Card title="Where visibility changed">
        <p className="text-sm text-mute">Previous week vs current period above. Each cell shows impressions, clicks and average position. A dash means no row was returned. Google hides some searches. Page counts can overlap and should never be added to estimate site totals.</p>
        {!digest.breakdown && <Empty>Waiting for the next successful comparison.</Empty>}
        {digest.breakdown?.map(group => <details key={group.dimension} className="mt-4" open={group.dimension === "page"}>
          <summary className="cursor-pointer font-semibold">{({page:"Selected landing pages", country:"Top markets in the earlier period", device:"Devices", query:"Disclosed search topics"})[group.dimension]} · {group.previousRows} → {group.currentRows} reported rows</summary>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Segment</th><th>Previous</th><th>Current</th></tr></thead>
            <tbody>{group.items.map(item => <tr key={item.name}><th scope="row" className="break-all">{item.name}</th>
              {[item.previous,item.current].map((m,i) => <td key={i}>{m ? [n(m.impressions),n(m.clicks),m.position.toFixed(1)].join(" / ") : "—"}</td>)}
            </tr>)}</tbody>
          </table></div>
        </details>)}
      </Card>}
      {(digest || res.state === "ok") && <Card title="Daily search summary">
        {digest ? <>
          <p className="text-sm text-mute">Google’s latest finalized reporting day was {digest.date} (Pacific time) when the worker checked on {fmtDT(digest.checkedAt)}. Refreshes daily.</p>
          <div className="table-wrap mt-3"><table className="table">
            <caption className="sr-only">Google web search performance by reporting day</caption>
            <thead><tr><th>Period</th><th>Impressions</th><th>Clicks</th><th>CTR</th><th>Average position</th></tr></thead>
            <tbody>{[{ label: "Latest finalized day", row: digest.current }, { label: "Previous calendar day", row: digest.previous }].map(({ label, row }) => {
              if (!row) return null;
              return <tr key={label}><th scope="row">{label}</th><td>{n(row.impressions)}</td><td>{n(row.clicks)}</td><td>{pct(row.ctr)}</td><td>{row.position.toFixed(1)}</td></tr>;
            })}</tbody>
          </table></div>
          {!digest.previous && <p className="text-sm text-mute">Google returned no comparison for the previous calendar day.</p>}
          <h3 className="mt-4 font-semibold">Most-seen pages with zero clicks</h3>
          {digest.opportunities.length ? <ol className="mt-2 space-y-1">{digest.opportunities.map((p) => <li key={p.url} className="break-all text-sm">{path(p.url)} · {n(p.impressions)} impressions · avg. position {p.position.toFixed(1)}
            {p.queries && <span className="block ps-4 text-mute">{p.queries.length ? p.queries.map((q) => q.term + " (" + q.impressions + " impressions, position " + q.position.toFixed(1) + ")").join(" · ") : "Individual search terms unavailable for this day."}</span>}
          </li>)}</ol> : <p className="text-sm text-mute">No reported page had impressions and zero clicks on this date.</p>}
        </> : <Empty>The daily worker is waiting for its first finalized Search Console report.</Empty>}
      </Card>}

      {res.state === "not_configured" && (
        <Card title="Not configured">
          <p><span className="badge">Not connected</span></p>
          <p className="mt-2 text-sm text-mute">Set <code className="mono">GSC_SERVICE_ACCOUNT_JSON</code> (the service-account key JSON, raw or base64) on the web service and add the service-account email as a user of the Search Console property <code className="mono">{gscSiteUrl()}</code> (override with <code className="mono">GSC_SITE_URL</code>). Sitemap submission needs Full permission. Nothing is estimated while this is missing.</p>
        </Card>
      )}

      {res.state === "error" && (
        <Card title="Google Search Console unavailable">
          <p><span className="badge badge-warn">Error</span></p>
          <p className="mt-2 text-sm text-mute">{res.message}</p>
          <p className="mt-2 text-xs text-dim">Property: {res.siteUrl}. Retried automatically after two minutes.</p>
        </Card>
      )}

      {res.state === "ok" && (() => {
        const r = res.report;
        return (
          <div className="grid gap-4">
            <p className="text-sm text-mute">{r.siteUrl} · {r.windows.cur.start} to {r.windows.cur.end} vs {r.windows.prev.start} to {r.windows.prev.end} · last updated {fmtDT(r.fetchedAt)} (cached for one hour)</p>
            <h2 className="mt-3 text-xl font-semibold">28-day search totals</h2>
            <Kpis r={r} />

            <Card title="Daily trend">
              <div className="grid gap-4 xl:grid-cols-2">
                <LineChart title="Clicks per day" labels={r.daily.map((d) => d.date)} current={r.daily.map((d) => d.clicks)} previous={r.prevDaily.map((d) => d.clicks)} prevLabels={r.prevDaily.map((d) => d.date)} currentLabel="Last 28 days" previousLabel="Previous 28 days" />
                <LineChart title="Impressions per day" labels={r.daily.map((d) => d.date)} current={r.daily.map((d) => d.impressions)} previous={r.prevDaily.map((d) => d.impressions)} prevLabels={r.prevDaily.map((d) => d.date)} currentLabel="Last 28 days" previousLabel="Previous 28 days" />
              </div>
            </Card>

            <div id="opportunities" className="scroll-mt-20">
              <Card title="Opportunities">
                {!r.opportunities.length ? <Empty>No opportunity passes the thresholds for this period.</Empty> : (
                  <div className="table-wrap max-h-[40rem] overflow-y-auto">
                    <table className="table">
                      <caption className="sr-only">SEO opportunities sorted by estimated gain</caption>
                      <thead><tr><th scope="col">Type</th><th scope="col">Page</th><th scope="col">Query</th><th scope="col">Signal</th><th scope="col">Recommended action</th><th scope="col" className="text-right">Est. clicks / 28 d</th></tr></thead>
                      <tbody>{r.opportunities.map((o, i) => (
                        <tr key={i}>
                          <td className="whitespace-nowrap"><span className={`badge ${KIND[o.kind].badge}`}>{KIND[o.kind].label}</span></td>
                          <td className="mono max-w-[200px] break-all text-xs"><a className="text-blue-2 hover:underline" href={o.page} target="_blank" rel="noopener noreferrer">{path(o.page)}</a></td>
                          <td className="max-w-[180px] break-words text-xs">{o.query ?? "—"}</td>
                          <td className="text-xs text-mute">{o.metric}</td>
                          <td className="min-w-[240px] text-xs">{o.action}</td>
                          <td className="mono text-right">+{n(Math.round(o.gain))}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                <Note>Rules: striking distance = position 4–20 with at least {n(Math.max(20, Math.round((r.totals?.impressions ?? 0) * 0.005)))} impressions; low CTR = page-1 position with CTR under half of a typical CTR curve (≈28% at #1, 15% #2, 11% #3, 8% #4, 7% #5, 3–5% #6–10); decaying = clicks down 30% or more vs the previous 28 days; cannibalization = one query where two or more of our pages each get impressions. The estimate is a rough upper bound from the CTR curve, not a forecast. Computed from query × page rows Google returns (anonymized queries are omitted).</Note>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Rows title="Top queries" rows={r.queries} head="Query" />
              <Rows title="Top pages" rows={r.pages} head="Page" />
            </div>

            <Card title="Sitemaps in Search Console">
              {r.sitemapsError ? <p className="text-sm text-danger">{r.sitemapsError}</p> : !r.sitemaps.length ? <Empty>No sitemap is registered for this property yet. Use “Resubmit sitemaps”.</Empty> : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Sitemaps registered in Search Console</caption>
                    <thead><tr><th scope="col">Sitemap</th><th scope="col">Last submitted</th><th scope="col">Last downloaded</th><th scope="col" className="text-right">URLs</th><th scope="col" className="text-right">Errors</th><th scope="col" className="text-right">Warnings</th></tr></thead>
                    <tbody>{r.sitemaps.map((s) => (
                      <tr key={s.path}>
                        <td className="mono break-all text-xs">{s.path}{s.isIndex && <span className="ml-2 badge">index</span>}{s.isPending && <span className="ml-2 badge badge-warn">pending</span>}</td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(s.lastSubmitted)}</td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(s.lastDownloaded)}</td>
                        <td className="mono text-right">{s.submittedUrls === null ? "—" : n(s.submittedUrls)}</td>
                        <td className={`mono text-right ${s.errors ? "text-danger" : ""}`}>{n(s.errors)}</td>
                        <td className={`mono text-right ${s.warnings ? "text-warn" : ""}`}>{n(s.warnings)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      <div className="mt-4">
        <Card title="Automatic resubmission">
          {last ? (
            <p className="text-sm text-mute">Last {last.trigger === "auto" ? "automatic" : "manual"} submission {fmtDT(last.at)}: {last.submitted.length} submitted{last.failed.length ? <>, <span className="text-danger">{last.failed.length} failed ({last.failed.map((f) => f.error).join("; ")})</span></> : null}.</p>
          ) : <p className="text-sm text-mute">No submission recorded yet.</p>}
          <Note>The <code className="mono">seo.gsc_sitemaps</code> job sends the sitemap index and changed sections after a release or hourly scan. A daily fallback runs when Search Console is configured.{can(user.role, "jobs.read") && <> <Link className="text-blue-2 hover:underline" href="/admin/jobs?type=seo.gsc_sitemaps">Open jobs &amp; workers →</Link></>}</Note>
        </Card>
      </div>
    </>
  );
}
