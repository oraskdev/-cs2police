import Link from "next/link";
import type { CaseStatus } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { CASE_STATUSES, CASE_STATUS_LABEL, SIGNAL_KPI_DAYS, SIGNAL_THRESHOLDS, caseKpis, inclusiveTo, listCases } from "@/lib/admin/safety";
import { isSteamId64 } from "@/lib/steam/ids";
import { Empty, F, FilterBar, Kpi, PageHead, Pager, fmtD, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Private cases" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const yn = (v: string | undefined) => (v === "1" ? true : v === "0" ? false : undefined);

export default async function CasesPage({ searchParams }: { searchParams: SP }) {
  await adminPage("cases.read");
  const lp = listParams(await searchParams);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const status = CASE_STATUSES.includes(g("status") as CaseStatus) ? (g("status") as CaseStatus) : undefined;
  const target = g("target");
  const targetBad = !!target && !isSteamId64(target);
  const filters = { status, reporterId: g("reporter") || undefined, targetSteamId: target && !targetBad ? target : undefined, from: lp.from, to: inclusiveTo(lp.get("to"), lp.to), enhanced: yn(g("enhanced")), removed: yn(g("removed")), signals: g("signals") === "1" || undefined };
  const [list, kpis] = await Promise.all([
    targetBad ? { rows: [], total: 0 } : listCases(filters, lp).catch(() => null),
    caseKpis().catch(() => null),
  ]);
  const params = { status, reporter: g("reporter"), target, from: g("from"), to: g("to"), enhanced: g("enhanced"), removed: g("removed"), signals: g("signals"), size: g("size") };
  const base = "/admin/cases";
  const now = new Date();

  return (
    <>
      <PageHead title="Private cases" lead="Cases are private report-preparation notes owned by the reporter. They are never published, never submitted anywhere by us, and are not findings about the reported account. This list shows metadata only." />
      <div className="mb-5 grid gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="All cases" value={kpis?.total ?? null} href={base} />
        <Kpi label="Prepared" value={kpis?.prepared ?? null} href={`${base}?status=PREPARED`} />
        <Kpi label="User-marked submitted" value={kpis?.submitted ?? null} href={`${base}?status=USER_MARKED_SUBMITTED`} sub="Self-declared; not verified" />
        <Kpi label="Archived" value={kpis?.archived ?? null} href={`${base}?status=ARCHIVED`} />
        <Kpi label="Removed by staff" value={kpis?.removed ?? null} href={`${base}?removed=1`} />
        <Kpi label={`Signals (${SIGNAL_KPI_DAYS}d)`} value={kpis?.flagged ?? null} href={`${base}?signals=1&from=${kpis ? fmtD(kpis.flaggedSince) : ""}`} sub="Possible volume / targeting" />
      </div>

      <FilterBar action={base}>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status ?? ""}><option value="">Any</option>{CASE_STATUSES.map((s) => <option key={s} value={s}>{CASE_STATUS_LABEL[s]}</option>)}</select></F>
        <F label="Reporter (internal id)" name="reporter"><input id="f-reporter" name="reporter" className="input mono" defaultValue={g("reporter")} maxLength={40} /></F>
        <F label="Target SteamID64" name="target"><input id="f-target" name="target" className="input mono" defaultValue={target} inputMode="numeric" maxLength={17} aria-invalid={targetBad || undefined} /></F>
        <F label="Created from" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={g("from")} /></F>
        <F label="Created to" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={g("to")} /></F>
        <F label="Enhanced" name="enhanced"><select id="f-enhanced" name="enhanced" className="select" defaultValue={g("enhanced")}><option value="">Any</option><option value="1">Enhanced</option><option value="0">Not enhanced</option></select></F>
        <F label="Removed" name="removed"><select id="f-removed" name="removed" className="select" defaultValue={g("removed")}><option value="">Any</option><option value="1">Removed only</option><option value="0">Not removed</option></select></F>
        <F label="Signals" name="signals"><select id="f-signals" name="signals" className="select" defaultValue={g("signals")}><option value="">Any</option><option value="1">Has signals</option></select></F>
      </FilterBar>
      {targetBad && <p role="alert" className="mb-3 text-sm text-danger">“{target}” is not a valid SteamID64 (17 digits starting with 7656). No results are shown for an invalid filter.</p>}

      {list === null ? (
        <Empty>The case list could not be loaded from the database. This is an error, not an empty list. Reload to try again.</Empty>
      ) : list.rows.length === 0 ? (
        <Empty>{list.total === 0 && Object.values(params).every((v) => !v) ? "No cases have been prepared yet." : "No cases match these filters."}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Private cases, newest first. Metadata only.</caption>
            <thead><tr><th scope="col">Case</th><th scope="col">Status</th><th scope="col">Reporter</th><th scope="col">Target SteamID</th><th scope="col">Created</th><th scope="col">Updated</th><th scope="col">Evidence</th><th scope="col">Signals at creation</th></tr></thead>
            <tbody>
              {list.rows.map((c) => {
                const s = c.signals;
                const expired = !!c.evidenceExpiresAt && c.evidenceExpiresAt <= now;
                return (
                  <tr key={c.id}>
                    <td><Link prefetch={false} href={`${base}/${c.id}`} className="mono font-semibold text-blue-2 underline-offset-2 hover:underline">{c.publicId}</Link>{c.enhanced && <span className="badge badge-blue ml-2">Enhanced</span>}</td>
                    <td><span className="badge">{CASE_STATUS_LABEL[c.status]}</span>{c.removedAt && <span className="badge badge-danger ml-1">Removed</span>}</td>
                    <td className="min-w-[140px]"><Link href={`/admin/users/${c.reporterId}`} className="text-blue-2 underline-offset-2 hover:underline">{c.reporterName}</Link>{c.reporterRestricted && <span className="badge badge-warn ml-1">Reporting off</span>}<br /><Link href={`${base}?reporter=${c.reporterId}`} className="text-xs text-dim hover:underline">All cases by reporter</Link></td>
                    <td><Link href={`${base}?target=${c.targetSteamId}`} className="mono text-silver hover:underline" title="Filter cases for this SteamID">{c.targetSteamId}</Link></td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(c.createdAt)}</td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(c.updatedAt)}</td>
                    <td className="whitespace-nowrap">{c.hasEvidence ? (expired ? <span className="text-warn">Stored, retention passed {fmtD(c.evidenceExpiresAt)}</span> : <>Stored{c.evidenceExpiresAt ? <span className="text-dim"> · expires {fmtD(c.evidenceExpiresAt)}</span> : <span className="text-dim"> · no expiry set</span>}</>) : <span className="text-dim">None</span>}</td>
                    <td className="min-w-[210px] text-xs text-mute">
                      {s.flagged && <span className="badge badge-warn mb-1">Review signal</span>}
                      <span className="block">Reporter’s cases in 24h: <strong className={s.reporter24h >= SIGNAL_THRESHOLDS.reporter24h ? "text-warn" : "text-silver"}>{s.reporter24h}</strong></span>
                      <span className="block">Distinct reporters for target: <strong className={s.targetReporters24h >= SIGNAL_THRESHOLDS.targetReporters24h ? "text-warn" : "text-silver"}>{s.targetReporters24h}</strong> in 24h · <strong className={s.targetReporters7d >= SIGNAL_THRESHOLDS.targetReporters7d ? "text-warn" : "text-silver"}>{s.targetReporters7d}</strong> in 7d</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {list && <Pager page={lp.page} size={lp.size} total={list.total} base={base} params={params} />}

      <p className="mt-4 max-w-3xl text-xs text-dim">
        Signals count activity in the 24 hours / 7 days up to each case’s creation and are highlighted from {SIGNAL_THRESHOLDS.reporter24h} cases by one reporter in 24h, {SIGNAL_THRESHOLDS.targetReporters24h} distinct reporters for one target in 24h, or {SIGNAL_THRESHOLDS.targetReporters7d} in 7d.
        Several people preparing cases about one account may indicate a coordinated targeting campaign against that account. It is a prompt to review the reporters and is never evidence against the reported account.
        Evidence text is not shown or exported here; it can only be revealed, with a reason and an audit record, on a single case. There are no bulk actions.
      </p>
    </>
  );
}
