import Link from "next/link";
import { Suspense } from "react";
import { adminPage } from "@/lib/admin";
import { integrationStatus } from "@/lib/env";
import { aiReferrals, breakdown, decayingPages, fmtPct, parseRange, rangeQuery, sitemapInventory, topSearches } from "@/lib/admin/analytics";
import { SEO_RULES, auditContent, auditTools, type SeoIssue } from "@/lib/admin/content";
import { Card, Empty, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { RangeBar } from "@/components/admin/analytics/RangeBar";
import { BarTable, Note } from "@/components/admin/analytics/charts";
import { GscPanel } from "@/components/admin/analytics/GscPanel";
import { parseGscDays, type GscDays } from "@/lib/gsc";

export const metadata = { title: "SEO & search" };

const SEV: Record<SeoIssue["severity"], string> = { error: "badge-danger", warn: "badge-warn", info: "badge-blue" };

function ConsolePanel({ name, token, env }: { name: string; token: boolean; env: string }) {
  return (
    <Card title={name}>
      {token ? (
        <><p><span className="badge badge-ok">Verified via DNS/meta token</span></p><p className="mt-2 text-sm text-mute">Ownership token is configured ({env}); the performance API is not connected. Impressions, clicks, queries and index coverage are therefore not shown.</p></>
      ) : (
        <><p><span className="badge badge-warn">Pending setup — no API authorization</span></p><p className="mt-2 text-sm text-mute">No verification token ({env}) is configured and no API access has been authorized. Nothing can be reported from {name}.</p></>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        {["Impressions", "Clicks", "Average position", "Indexed pages"].map((k) => <div key={k} className="rounded-lg border border-line p-2"><dt className="text-xs text-dim">{k}</dt><dd className="font-semibold text-mute">Unavailable</dd></div>)}
      </dl>
    </Card>
  );
}

async function Sitemaps() {
  const inv = await sitemapInventory();
  const rows = [inv.index, ...inv.children];
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-line p-3"><p className="text-xs text-dim">URLs in our sitemaps (counted now)</p><p className="mono text-xl font-bold">{inv.totalUrls === null ? <span className="text-base text-mute">Unavailable</span> : inv.totalUrls.toLocaleString("en-US")}</p></div>
        <div className="rounded-lg border border-line p-3"><p className="text-xs text-dim">Submitted to search engines</p><p className="text-sm font-semibold text-mute">Unavailable — the sitemaps report is not queried</p></div>
        <div className="rounded-lg border border-line p-3"><p className="text-xs text-dim">Indexed</p><p className="text-sm font-semibold text-mute">Unavailable — not exposed by the Search Analytics API</p></div>
      </div>
      <div className="table-wrap mt-3">
        <table className="table">
          <caption className="sr-only">Sitemap inventory</caption>
          <thead><tr><th scope="col">Sitemap</th><th scope="col">Last fetch status</th><th scope="col" className="text-right">URLs listed</th></tr></thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.path}>
                <td className="mono break-all">{s.path}{i === 0 && inv.children.length > 0 && <span className="ml-2 badge">index</span>}</td>
                <td>{s.ok ? <span className="badge badge-ok">HTTP {s.status}</span> : <span className="badge badge-danger">{s.status ? `HTTP ${s.status}` : `Failed: ${s.error ?? "unknown"}`}</span>}</td>
                <td className="mono text-right">{s.urls === null ? (i === 0 && s.ok ? "—" : "Unavailable") : s.urls.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Note>Fetched server-side from our own origin at {fmtDT(inv.fetchedAt)}. “URLs listed” is what our sitemaps contain — it says nothing about what a search engine has received or indexed.{inv.skipped ? ` ${inv.skipped} child sitemap entr${inv.skipped === 1 ? "y was" : "ies were"} skipped (not on our origin, or over the limit of 40).` : ""}</Note>
    </>
  );
}

function IssueTable({ issues }: { issues: SeoIssue[] }) {
  if (!issues.length) return <Empty>No issues found by the local audit.</Empty>;
  return (
    <div className="table-wrap max-h-[28rem] overflow-y-auto">
      <table className="table">
        <caption className="sr-only">SEO audit issues</caption>
        <thead><tr><th scope="col">Severity</th><th scope="col">Issue</th><th scope="col">Where</th><th scope="col">Detail</th></tr></thead>
        <tbody>{issues.map((i, k) => <tr key={k}><td><span className={`badge ${SEV[i.severity]}`}>{i.severity}</span></td><td className="whitespace-nowrap">{i.kind}</td><td className="mono max-w-[260px] break-words text-xs">{i.href ? <Link prefetch={false} className="text-blue-2 hover:underline" href={i.href}>{i.where}</Link> : i.where}</td><td className="text-mute">{i.detail}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export default async function SeoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("analytics.read");
  const sp = await searchParams;
  const r = parseRange(sp);
  const gscDays = parseGscDays(sp.gsc);
  const gscHref = (d: GscDays) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "gsc") u.set(k, v);
    u.set("gsc", String(d));
    return `/admin/seo?${u}#gsc`;
  };
  const sitemapParams = new URLSearchParams(Object.entries(sp).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  sitemapParams.set("sitemaps", "1");
  const q = rangeQuery(r);
  const integ = integrationStatus();
  const toolAudit = auditTools();
  const [contentIssues, ai, noResults, notFound, decay] = await Promise.all([auditContent(), aiReferrals(r.cur, r), topSearches(r.cur, r, true), breakdown("404s", r.cur, r, 1, 10), decayingPages(r)]);
  const order = { error: 0, warn: 1, info: 2 };
  const issues = [...toolAudit.issues, ...contentIssues].sort((a, b) => order[a.severity] - order[b.severity] || a.kind.localeCompare(b.kind));
  const issueSize = 40;
  const requestedPage = Number(sp.page);
  const issuePage = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, Math.max(1, Math.ceil(issues.length / issueSize))) : 1;
  const aiViews = ai.reduce((a, x) => a + x.views, 0);
  return (
    <>
      <PageHead title="SEO & search" lead="What we can verify ourselves: our sitemaps, a local on-page audit, identifiable AI referrals and content opportunities. Search-engine numbers come only from the read-only Search Console API when it is configured — nothing here is estimated or invented." />
      <RangeBar r={r} action="/admin/seo" />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Audit issues" value={issues.length} href="#audit" sub={`${issues.filter((i) => i.severity === "error").length} errors`} />
        <Kpi label="Identifiable AI referrals" value={aiViews} href="#ai" sub="Page views — undercount" />
        <Kpi label="404 paths" value={notFound.total} href={`/admin/analytics/404s${q}`} sub="In the selected period" />
        <Kpi label="Tools excluded from index" value={toolAudit.excluded.length} href="#excluded" sub="Status: unavailable" />
      </div>

      <div id="gsc" className="mt-4 scroll-mt-20">
        <p className="mb-2 text-sm"><a className="text-blue-2 underline" href="/admin/seo/search-console">Open the full Search Console report and sitemap resubmission</a></p>
        <p className="mb-2 text-sm"><Link prefetch={false} className="text-blue-2 underline" href="/admin/seo/autopilot">Open the SEO autopilot: Google index coverage, live page audit and the prioritised action list</Link></p>
        <p className="mb-2 text-sm"><Link prefetch={false} className="text-blue-2 underline" href="/admin/seo/changes">SEO changes: title and description history, measurement and rollback</Link> · <Link prefetch={false} className="text-blue-2 underline" href="/admin/seo/growth">Growth intelligence: emerging queries, positions 11–30, declining pages, internal searches</Link></p>
        <Suspense fallback={<Card title="Google Search Console"><p className="text-sm text-mute" role="status">Loading Search Console data…</p></Card>}><GscPanel days={gscDays} hrefFor={gscHref} /></Suspense>
        <p className="mt-1 text-xs text-dim">Site ownership token (GOOGLE_SITE_VERIFICATION): {integ.GOOGLE_SITE_VERIFICATION}. The token only verifies ownership; the data above comes from the separate read-only API.</p>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ConsolePanel name="Bing Webmaster Tools" token={integ.BING_SITE_VERIFICATION === "configured"} env="BING_SITE_VERIFICATION" />
      </div>

      <div className="mt-4 grid gap-4">
        <Card title="Sitemap inventory">
          <div id="sitemaps" className="scroll-mt-32">
            {sp.sitemaps === "1" ? <Suspense fallback={<p className="text-sm text-mute" role="status">Checking live sitemaps…</p>}><Sitemaps /></Suspense> :
              <Link prefetch={false} className="btn btn-ghost btn-sm" href={`/admin/seo?${sitemapParams}#sitemaps`}>Check live sitemaps</Link>}
          </div>
        </Card>

        <div id="audit" className="scroll-mt-20">
          <Card title="SEO audit (computed locally)">
            <IssueTable issues={issues.slice((issuePage - 1) * issueSize, issuePage * issueSize)} />
            {issues.length > issueSize && <Pager page={issuePage} size={issueSize} total={issues.length} base="/admin/seo" params={Object.fromEntries(Object.entries(sp).filter((v): v is [string, string] => typeof v[1] === "string" && v[0] !== "sitemaps"))} />}
            <Note>Checks live tools in the registry and published CMS content: missing or duplicate titles, descriptions outside {SEO_RULES.descMin}–{SEO_RULES.descMax} characters, duplicate H1s, thin content (tools under {SEO_RULES.thinToolWords} words of explanatory copy, articles under {SEO_RULES.thinContentWords} words), and published items flagged noindex or outdated. It does not crawl rendered pages.</Note>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div id="excluded" className="scroll-mt-20">
            <Card title="Excluded from indexing (unavailable tools)">
              {toolAudit.excluded.length === 0 ? <Empty>Every tool in the registry is live.</Empty> : (
                <div className="table-wrap max-h-80 overflow-y-auto"><table className="table"><caption className="sr-only">Unavailable tools</caption><thead><tr><th scope="col">Tool</th><th scope="col">Reason</th></tr></thead><tbody>{toolAudit.excluded.map((t) => <tr key={t.slug}><td className="mono">/{t.slug}</td><td className="text-mute">{t.reason}</td></tr>)}</tbody></table></div>
              )}
              <Note>Unavailable tools are noindexed, left out of sitemaps and never counted as shipped.</Note>
            </Card>
          </div>
          <Card title="Missing internal links">
            {toolAudit.inbound.length === 0 ? <Empty>Every live tool has at least {SEO_RULES.minInbound} inbound “related” references.</Empty> : (
              <div className="table-wrap max-h-80 overflow-y-auto"><table className="table"><caption className="sr-only">Tools with few inbound related links</caption><thead><tr><th scope="col">Tool</th><th scope="col" className="text-right">Inbound “related” references</th></tr></thead><tbody>{toolAudit.inbound.map((t) => <tr key={t.slug}><td className="mono"><Link prefetch={false} className="text-blue-2 hover:underline" href={`/${t.slug}`}>/{t.slug}</Link></td><td className="mono text-right">{t.inbound}</td></tr>)}</tbody></table></div>
            )}
            <Note>Live tools referenced by fewer than {SEO_RULES.minInbound} other live tools in the registry’s `related` lists.</Note>
          </Card>
        </div>

        <div id="ai" className="scroll-mt-20">
          <Card title="AI referral estimates">
            <BarTable caption="Identifiable AI assistant referrals" rows={ai.map((x) => ({ label: x.key, value: x.views, sub: `${x.visitors.toLocaleString("en-US")} visitors` }))} labelHead="Assistant" valueHead="Page views" empty="No identifiable AI-assistant referrals in this period." />
            <Note>Identifiable referrals only (a known assistant host as referrer, or a matching utm_source). Most AI traffic arrives without a referrer, so this is an undercount — not an estimate of total AI-driven visits.</Note>
          </Card>
        </div>

        <Card title="Content opportunities">
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Site searches with no results</h3>
              {noResults.length === 0 ? <Empty>No data collected yet — the site does not emit a “search” event with result counts.</Empty> : <BarTable caption="Searches with no results" rows={noResults.map((s) => ({ label: s.q, value: s.noResults }))} labelHead="Query" valueHead="No-result searches" empty="" />}
            </div>
            <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">404 paths <Link prefetch={false} className="ml-1 text-xs text-blue-2" href={`/admin/analytics/404s${q}`}>View all →</Link></h3>
              <BarTable caption="404 paths" rows={notFound.rows.map((x) => ({ label: String(x.key), value: Number(x.hits) }))} labelHead="Path" valueHead="Hits" empty="No 404s recorded in the error log for this period." />
              <p className="mt-2 text-xs text-dim">Fix with a <Link prefetch={false} className="text-blue-2 underline" href="/admin/content/redirects">redirect</Link> or new content.</p>
            </div>
            <div className="min-w-0"><h3 className="mb-2 text-sm font-semibold">Pages with decaying views</h3>
              {!r.compare ? <Empty>Turn comparison on to see decaying pages.</Empty> : decay.length === 0 ? <Empty>No page with at least 10 views in the previous period lost views.</Empty> : (
                <div className="table-wrap"><table className="table"><caption className="sr-only">Pages with fewer views than the previous period</caption><thead><tr><th scope="col">Path</th><th scope="col" className="text-right">Previous</th><th scope="col" className="text-right">Current</th><th scope="col" className="text-right">Change</th></tr></thead><tbody>{decay.map((p) => <tr key={p.path}><td className="mono max-w-[180px] break-words text-xs">{p.path}</td><td className="mono text-right">{p.prev}</td><td className="mono text-right">{p.cur}</td><td className="mono text-right">{fmtPct(p.change)}</td></tr>)}</tbody></table></div>
              )}
            </div>
          </div>
        </Card>

        <Card title="Competitor & keyword research">
          <p><span className="badge">Not connected</span></p>
          <p className="mt-2 text-sm text-mute">Not connected — requires a licensed keyword data source. No keyword volumes, rankings or competitor figures are shown because we have no lawful source for them.</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1"><label className="label" htmlFor="kw">Keyword or competitor domain</label><input id="kw" className="input" disabled aria-describedby="kw-reason" placeholder="Unavailable" /></div>
            <button type="button" className="btn btn-ghost" disabled aria-describedby="kw-reason">Research</button>
          </div>
          <p id="kw-reason" className="mt-2 text-xs text-dim">Disabled: no licensed keyword data source is connected.</p>
        </Card>
      </div>
    </>
  );
}
