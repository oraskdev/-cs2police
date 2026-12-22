import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { autopilotOverview, SEO_PAGE_SIZE, type OverviewFilter } from "@/lib/seo-autopilot";
import { Card, Empty, PageHead, fmtDT } from "@/components/admin/ui";
import { ResultAction } from "@/components/admin/finance/ResultAction";

export const metadata = { title: "SEO autopilot" };
export const dynamic = "force-dynamic";

const SEV: Record<string, string> = { high: "badge-danger", medium: "badge-warn", low: "badge" };
const KIND_LABEL: Record<string, string> = {
  broken_url: "Broken URL", noindex_in_sitemap: "Noindex in sitemap", canonical_mismatch: "Canonical", google_canonical: "Google canonical", robots_blocked: "robots.txt",
  google_fetch_error: "Fetch error", crawled_not_indexed: "Crawled, not indexed", not_discovered: "Not indexed yet", title_length: "Title length", title_missing: "Missing title",
  description_length: "Description length", description_missing: "Missing description", h1_count: "H1", duplicate_title: "Duplicate title", duplicate_description: "Duplicate description",
  visibility_drop: "Search visibility", low_ctr: "Low CTR", striking_distance: "Striking distance", query_not_in_title: "Query vs title", auto_indexnow: "IndexNow", auto_sitemap: "Sitemap",
};

type Search = OverviewFilter;

export default async function SeoAutopilotPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("analytics.read");
  const sp: Search = Object.fromEntries(Object.entries(await searchParams).filter((v): v is [string, string] => typeof v[1] === "string"));
  const manage = can(user.role, "jobs.manage");
  const edit = can(user.role, "content.publish");
  const o = await autopilotOverview(sp);
  const status = sp.status ?? "OPEN";
  const { actions: shown, autos, kinds, important, covRows } = o;
  const q = (p: Partial<Search>) => {
    const s = new URLSearchParams(Object.entries({ status, sev: sp.sev, kind: sp.kind, ...p }).filter(([, v]) => v) as [string, string][]);
    return `/admin/seo/autopilot?${s}`;
  };
  const s = o.stats;

  return (
    <>
      <PageHead
        title="SEO autopilot"
        lead="Watches how Google sees every sitemap URL (URL Inspection API), audits each live page, reads Search Console performance and turns it into a prioritised to-do list. Safe fixes run on their own: IndexNow pings for pages Google has not indexed yet and sitemap resubmission when Google has not read it recently. Title and description changes go through the quality gate and are tracked with rollback on the SEO changes page; they are only applied automatically if you turn that on in settings."
        actions={<ResultAction label="Run now" url="/api/admin/seo/autopilot" payload={{ op: "run" }} tone="primary" disabled={!manage} disabledReason={manage ? undefined : "Needs the jobs.manage permission."} />}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Indexed by Google" value={s.inspected ? `${s.indexed} / ${s.inspected}` : "Not checked yet"} sub={`${s.inspected} of ${s.urls} sitemap URLs inspected so far`} />
        <Stat label="Key pages indexed" value={`${s.importantIndexed} / ${s.important}`} sub="Home, report, checkers, tools…" tone={s.important && s.importantIndexed < s.important ? "warn" : undefined} />
        <Stat label="Open actions" value={String(s.open)} sub={`${s.high} high priority`} tone={s.high ? "danger" : undefined} />
        <Stat label="Last run" value={o.last ? fmtDT(o.last.at) : "Never"} sub={o.last ? (o.last.gsc === "ok" ? `${o.last.opened} opened · ${o.last.resolved} resolved · ${o.last.indexNow} IndexNow` : o.last.gsc === "error" ? `Search Console error: ${o.last.gscError ?? ""}` : "Search Console not configured") : "Runs every 6 hours"} />
      </div>
      <p className="mt-2 text-xs text-dim">“Indexed” comes from Google&apos;s URL Inspection API for each URL. It is not the sitemap “indexed” count, which Google no longer fills in reliably. Inspection runs every 2 hours, 30 URLs at a time, inside Google&apos;s daily quota.</p>

      {o.last?.automatic?.length ? (
        <Card title="What the last run did automatically">
          <ul className="list-disc space-y-1 pl-5 text-sm text-mute">{o.last.automatic.map((t) => <li key={t}>{t}</li>)}</ul>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          title={`Actions (${o.actionTotal})`}
          actions={
            <div className="flex flex-wrap gap-2 text-sm">
              {["OPEN", "DONE", "DISMISSED", "RESOLVED", "ALL"].map((st) => <Link prefetch={false} key={st} href={q({ status: st })} className={`btn btn-sm ${status === st ? "btn-primary" : "btn-ghost"}`}>{st === "RESOLVED" ? "Auto-resolved" : st.charAt(0) + st.slice(1).toLowerCase()}</Link>)}
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            {["high", "medium", "low"].map((v) => <Link prefetch={false} key={v} href={q({ sev: sp.sev === v ? undefined : v })} className={`badge ${sp.sev === v ? "badge-blue" : SEV[v]}`}>{v}</Link>)}
            {kinds.map((k) => <Link prefetch={false} key={k} href={q({ kind: sp.kind === k ? undefined : k })} className={`badge ${sp.kind === k ? "badge-blue" : ""}`}>{KIND_LABEL[k] ?? k}</Link>)}
          </div>
          {shown.length === 0 ? <Empty>{status === "OPEN" ? (o.last ? "Nothing to do in this view." : "The first run has not happened yet. Press Run now or wait for the schedule.") : "No actions in this view."}</Empty> : (
            <ul className="divide-y divide-line">
              {shown.map((a) => {
                const sug = (a.data as { suggestion?: { title: string; description: string } } | null)?.suggestion;
                return (
                  <li key={a.id} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm"><span className={`badge ${SEV[a.severity] ?? "badge"}`}>{a.severity}</span><span className="badge">{KIND_LABEL[a.kind] ?? a.kind}</span><a href={a.path} target="_blank" rel="noreferrer" className="mono break-all text-blue-2 underline underline-offset-2">{a.path}</a></p>
                        <p className="mt-1 font-semibold text-silver">{a.title}</p>
                        <p className="mt-1 text-sm text-mute">{a.detail}</p>
                        {sug && (
                          <div className="mt-2 rounded-lg border border-line bg-ink-2 p-3 text-sm">
                            <p className="text-xs font-semibold uppercase tracking-wider text-dim">AI suggestion (review before using)</p>
                            <p className="mt-1 text-silver">{sug.title}</p>
                            <p className="mt-1 text-mute">{sug.description}</p>
                            {edit && a.status === "OPEN" && <div className="mt-2"><ResultAction small tone="primary" label="Check and apply" url="/api/admin/seo/changes" payload={{ op: "propose", path: a.path, title: sug.title, description: sug.description, actionId: a.id, apply: true }} confirm="Run the quality gate and apply this title and description? It goes live with the next deploy, is measured for 28 days and can be rolled back on the SEO changes page." /></div>}
                          </div>
                        )}
                        <p className="mt-1 text-xs text-dim">First seen {fmtDT(a.createdAt)} · updated {fmtDT(a.updatedAt)}{a.resolvedAt ? ` · closed ${fmtDT(a.resolvedAt)}` : ""}</p>
                      </div>
                      {manage && (
                        <div className="flex shrink-0 gap-2">
                          {a.status === "OPEN" ? (
                            <>
                              <ResultAction small label="Done" url="/api/admin/seo/autopilot" payload={{ op: "status", id: a.id, status: "DONE" }} />
                              <ResultAction small label="Dismiss" url="/api/admin/seo/autopilot" payload={{ op: "status", id: a.id, status: "DISMISSED" }} confirm="Dismiss this action? It will not reopen." />
                            </>
                          ) : <ResultAction small label="Reopen" url="/api/admin/seo/autopilot" payload={{ op: "status", id: a.id, status: "OPEN" }} />}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {o.actionTotal > SEO_PAGE_SIZE && <PageLinks page={o.page} total={o.actionTotal} href={(page) => q({ page: String(page), cov: sp.cov, covPage: sp.covPage })} />}
        </Card>

        <div className="space-y-6">
          <Card title="Google index coverage">
            {o.coverage.length === 0 ? <Empty>No inspections yet.</Empty> : (
              <ul className="space-y-1 text-sm">
                {o.coverage.map(([label, count]) => (
                  <li key={label} className="flex justify-between gap-3"><Link prefetch={false} href={`/admin/seo/autopilot?cov=${encodeURIComponent(label)}`} className="text-blue-2 underline underline-offset-2">{label}</Link><span className="mono text-silver">{count}</span></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Key pages">
            <ul className="space-y-2 text-sm">
              {important.map((r) => (
                <li key={r.url} className="flex items-start justify-between gap-2">
                  <span className="mono break-all text-silver">{r.path}</span>
                  <span className={`badge shrink-0 ${r.verdict === "PASS" ? "badge-ok" : r.verdict ? "badge-warn" : ""}`}>{r.verdict === "PASS" ? "Indexed" : r.coverageState ? r.coverageState.replace("URL is unknown to Google", "Unknown to Google") : "Not checked"}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Automatic fixes">
            {autos.length === 0 ? <Empty>None yet.</Empty> : (
              <ul className="space-y-2 text-sm">{autos.map((a) => <li key={a.id}><p className="text-silver">{a.title}</p><p className="text-xs text-dim">{fmtDT(a.resolvedAt ?? a.updatedAt)}</p></li>)}</ul>
            )}
          </Card>
        </div>
      </div>

      {sp.cov && (
        <Card title={`URLs: ${sp.cov} (${o.coverageTotal})`} actions={<Link prefetch={false} href="/admin/seo/autopilot" className="btn btn-ghost btn-sm">Close</Link>}>
          <div id="coverage" className="overflow-x-auto scroll-mt-32">
            <table className="table w-full text-sm">
              <thead><tr><th>Path</th><th>Last crawl</th><th>Inspected</th><th>HTTP</th><th>Title</th></tr></thead>
              <tbody>{covRows.map((r) => <tr key={r.url}><td className="mono break-all">{r.path}</td><td>{fmtDT(r.lastCrawlAt)}</td><td>{fmtDT(r.inspectedAt)}</td><td>{r.httpStatus ?? "—"}</td><td className="max-w-[28rem] truncate">{r.title ?? "—"}</td></tr>)}</tbody>
            </table>
          </div>
          {o.coverageTotal > SEO_PAGE_SIZE && <PageLinks page={o.covPage} total={o.coverageTotal} href={(page) => q({ cov: sp.cov, covPage: String(page), page: sp.page }) + "#coverage"} />}
        </Card>
      )}
    </>
  );
}

function PageLinks({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const pages = Math.ceil(total / SEO_PAGE_SIZE);
  return <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    {page > 1 && <Link prefetch={false} className="btn btn-ghost btn-sm" href={href(page - 1)}>Previous</Link>}
    <span>Page {page} of {pages}</span>
    {page < pages && <Link prefetch={false} className="btn btn-ghost btn-sm" href={href(page + 1)}>Next</Link>}
  </nav>;
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" | "danger" }) {
  return (
    <div className="panel p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
      <p className={`mono mt-1 text-2xl font-bold ${tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-silver"}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-dim">{sub}</p>}
    </div>
  );
}
