import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { DIMENSIONS, breakdown, fmtPct, isDimension, parseRange, rangeParams, rangeQuery } from "@/lib/admin/analytics";
import { Empty, PageHead, Pager } from "@/components/admin/ui";
import { RangeBar } from "@/components/admin/analytics/RangeBar";

export const metadata = { title: "Analytics drilldown" };

export default async function AnalyticsDrilldown({ params, searchParams }: { params: Promise<{ dimension: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("analytics.read");
  const { dimension } = await params;
  const dim = decodeURIComponent(dimension);
  if (!isDimension(dim)) notFound();
  const sp = await searchParams;
  const r = parseRange(sp);
  const lp = listParams(sp, 25);
  const t = await breakdown(dim, r.cur, r, lp.page, lp.size);
  const meta = DIMENSIONS[dim];
  const base = `/admin/analytics/${encodeURIComponent(dim)}`;
  const canExport = can(user.role, "analytics.export");
  return (
    <>
      <PageHead
        title={meta.title}
        lead={meta.lead}
        actions={<>
          <Link href={`/admin/analytics${rangeQuery(r)}`} className="btn btn-ghost btn-sm">← Analytics</Link>
          {canExport
            ? <a className="btn btn-ghost btn-sm" href={`/api/admin/analytics/export${rangeQuery(r, { dimension: dim })}`} download>Export CSV</a>
            : <span className="inline-flex flex-col gap-1"><button type="button" className="btn btn-ghost btn-sm" disabled title="Requires the analytics.export permission">Export CSV</button><span className="text-xs text-dim">Requires the analytics.export permission</span></span>}
        </>}
      />
      <RangeBar r={r} action={base} />
      <nav aria-label="Drilldown dimensions" className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(DIMENSIONS) as (keyof typeof DIMENSIONS)[]).map((d) => (
          <Link key={d} href={`/admin/analytics/${encodeURIComponent(d)}${rangeQuery(r)}`} aria-current={d === dim ? "page" : undefined} className={`btn btn-sm ${d === dim ? "btn-primary" : "btn-ghost"}`}>{DIMENSIONS[d].title}</Link>
        ))}
      </nav>
      {t.unavailable ? (
        <Empty>{t.unavailable}</Empty>
      ) : t.rows.length === 0 ? (
        <Empty>{dim === "404s" || dim === "errors" ? "No matching entries in the error log for this period." : "No data recorded for this period with the current filters."}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{meta.title}, {r.from} to {r.to}</caption>
            <thead><tr>{t.columns.map((c) => <th key={c.key} scope="col" className={c.numeric ? "text-right" : undefined}>{c.label}</th>)}</tr></thead>
            <tbody>
              {t.rows.map((row, i) => (
                <tr key={i}>
                  {t.columns.map((c) => {
                    const v = row[c.key];
                    return <td key={c.key} className={c.numeric ? "mono text-right" : "max-w-[360px] break-words"}>{c.pct ? fmtPct(v as number | null) : v === null || v === undefined ? "—" : typeof v === "number" ? v.toLocaleString("en-US") : v}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!t.unavailable && <Pager page={lp.page} size={lp.size} total={t.total} base={base} params={{ ...rangeParams(r), ...(r.preset === "custom" ? { range: "custom" } : {}), size: lp.size === 25 ? undefined : String(lp.size) }} />}
      <p className="mt-3 text-xs text-dim">Visitors are daily-rotating anonymous hashes: a person returning on another day counts again. The CSV export contains the same aggregated rows (up to 5,000), never visitor-level data, and every export is written to the audit log.</p>
    </>
  );
}
