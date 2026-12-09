import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { ABUSE_STATUSES, ABUSE_TYPES, inclusiveTo, listAbuse } from "@/lib/admin/safety";
import { Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Abuse reports" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const TYPE_LABEL: Record<string, string> = { case_misuse: "Case misuse", harassment: "Harassment", content: "Content", impersonation: "Impersonation", other: "Other", team_finder: "Team Finder", team: "Team", tournament: "Tournament" };
const tone = (s: string) => (s === "OPEN" ? "badge-warn" : s === "RESOLVED" ? "badge-ok" : "");

export default async function AbusePage({ searchParams }: { searchParams: SP }) {
  await adminPage("cases.read");
  const lp = listParams(await searchParams);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const status = (ABUSE_STATUSES as readonly string[]).includes(g("status")) ? g("status") : undefined;
  const type = (ABUSE_TYPES as readonly string[]).includes(g("type")) ? g("type") : undefined;
  const [list, counts] = await Promise.all([
    listAbuse({ status, type, from: lp.from, to: inclusiveTo(lp.get("to"), lp.to) }, lp).catch(() => null),
    db.abuseReport.groupBy({ by: ["status"], _count: { _all: true } }).catch(() => null),
  ]);
  const n = (s: string) => (counts ? counts.find((c) => c.status === s)?._count._all ?? 0 : null);
  const base = "/admin/abuse";
  const params = { status, type, from: g("from"), to: g("to"), size: g("size") };

  return (
    <>
      <PageHead title="Abuse reports" lead="Complaints sent through the public abuse form: misuse of cases, harassment, content and impersonation. The list shows metadata only; open a report to read it." />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Open" value={n("OPEN")} href={`${base}?status=OPEN`} sub="Waiting for review" />
        <Kpi label="Resolved" value={n("RESOLVED")} href={`${base}?status=RESOLVED`} />
        <Kpi label="Dismissed" value={n("DISMISSED")} href={`${base}?status=DISMISSED`} />
        <Kpi label="All reports" value={counts ? counts.reduce((a, c) => a + c._count._all, 0) : null} href={base} />
      </div>
      <FilterBar action={base}>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status ?? ""}><option value="">Any</option>{ABUSE_STATUSES.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}</select></F>
        <F label="Type" name="type"><select id="f-type" name="type" className="select" defaultValue={type ?? ""}><option value="">Any</option>{ABUSE_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></F>
        <F label="Received from" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={g("from")} /></F>
        <F label="Received to" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={g("to")} /></F>
      </FilterBar>
      {list === null ? <Empty>The abuse queue could not be loaded from the database. This is an error, not an empty queue.</Empty> : list.rows.length === 0 ? (
        <Empty>{status || type || g("from") || g("to") ? "No abuse reports match these filters." : "No abuse reports have been received."}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Abuse reports, newest first</caption>
            <thead><tr><th scope="col">Reference</th><th scope="col">Status</th><th scope="col">Type</th><th scope="col">Subject reference</th><th scope="col">From</th><th scope="col">Received</th><th scope="col">Closed</th></tr></thead>
            <tbody>
              {list.rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`${base}/${r.id}`} className="mono font-semibold text-blue-2 hover:underline">{r.id.slice(-8).toUpperCase()}</Link></td>
                  <td><span className={`badge ${tone(r.status)}`}>{r.status}</span></td>
                  <td>{TYPE_LABEL[r.subjectType] ?? r.subjectType}</td>
                  <td className="max-w-[260px] truncate text-mute" title={r.subjectRef ?? undefined}>{r.subjectRef ?? "—"}</td>
                  <td>{r.reporterUserId ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${r.reporterUserId}`}>Signed-in user</Link> : <span className="text-dim">Anonymous</span>}</td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(r.createdAt)}</td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(r.resolvedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list && <Pager page={lp.page} size={lp.size} total={list.total} base={base} params={params} />}
    </>
  );
}
