import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { auditWhere } from "@/lib/admin/users";
import { Empty, F, FilterBar, JsonDiff, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { DownloadButton } from "@/components/admin/users/DownloadButton";

export const metadata = { title: "Audit log" };

type SP = Record<string, string | string[] | undefined>;
const KEYS = ["q", "actor", "action", "subjectType", "subjectId", "from", "to"] as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await adminPage("audit.read");
  const lp = listParams(await searchParams, 50);
  const where = auditWhere(lp.get, lp.q, lp.from, lp.to);
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: lp.skip, take: lp.take }),
    db.auditLog.count({ where }),
  ]);
  const actors = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))] } }, select: { id: true, personaName: true } });
  const nameOf = (id: string | null) => (id ? actors.find((a) => a.id === id)?.personaName ?? id : "System");
  const params: Record<string, string | undefined> = Object.fromEntries(KEYS.map((k) => [k, lp.get(k) || undefined]));
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  const v = (k: string) => lp.get(k) ?? "";
  const subjectHref = (type: string | null, id: string | null) => (type === "User" && id && id !== "bulk" && id !== "list" ? `/admin/users/${id}` : type === "Ticket" && id ? `/admin/support/${id}` : null);

  return (
    <>
      <PageHead
        title="Audit log"
        lead="Append-only record of every admin mutation and security event. Records cannot be edited or deleted; sensitive values are redacted before they are written."
        actions={can(user.role, "audit.export")
          ? <DownloadButton url={`/api/admin/audit/export${qs ? `?${qs}` : ""}`} label={qs ? "Export filtered CSV" : "Export CSV"} />
          : <ActionButton label="Export CSV" url="/api/admin/audit/export" small disabled disabledReason="Only an OWNER can export the audit log." />}
      />
      <FilterBar action="/admin/audit">
        <F label="Search" name="q"><input id="f-q" name="q" className="input" defaultValue={v("q")} placeholder="Action, reason or ID" /></F>
        <F label="Actor ID" name="actor"><input id="f-actor" name="actor" className="input" defaultValue={v("actor")} placeholder="User ID, or: system" /></F>
        <F label="Action" name="action"><input id="f-action" name="action" className="input" defaultValue={v("action")} placeholder="user.suspend or user.*" /></F>
        <F label="Subject type" name="subjectType"><input id="f-subjectType" name="subjectType" className="input" defaultValue={v("subjectType")} placeholder="User, Order, Case…" /></F>
        <F label="Subject ID" name="subjectId"><input id="f-subjectId" name="subjectId" className="input" defaultValue={v("subjectId")} /></F>
        <F label="From" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={v("from")} /></F>
        <F label="To" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={v("to")} /></F>
      </FilterBar>
      {rows.length === 0 ? <Empty>{qs ? "No audit records match these filters." : "No audit records exist yet."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Audit records, newest first. Expand a row's change column to see before and after values.</caption>
            <thead><tr><th scope="col">When</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Subject</th><th scope="col">Reason</th><th scope="col">IP hash</th><th scope="col">Change</th></tr></thead>
            <tbody>
              {rows.map((a) => {
                const sh = subjectHref(a.subjectType, a.subjectId);
                return (
                  <tr key={a.id}>
                    <td className="mono whitespace-nowrap text-xs">{fmtDT(a.createdAt)}</td>
                    <td className="text-sm">{a.actorId ? <Link className="text-blue-2 hover:underline" href={`/admin/audit?actor=${a.actorId}`}>{nameOf(a.actorId)}</Link> : "System"}{a.actorRole ? <span className="block text-xs text-dim">{a.actorRole}</span> : null}</td>
                    <td><Link className="mono text-xs text-blue-2 hover:underline" href={`/admin/audit?action=${encodeURIComponent(a.action)}`}>{a.action}</Link></td>
                    <td className="text-xs">{a.subjectType ?? "—"}{a.subjectId ? <span className="mono block break-all">{sh ? <Link className="text-blue-2 hover:underline" href={sh}>{a.subjectId}</Link> : a.subjectId}</span> : null}</td>
                    <td className="max-w-[260px] break-words text-sm text-mute">{a.reason ?? "—"}</td>
                    <td className="mono text-xs text-dim">{a.ipHash ?? "—"}</td>
                    <td>{a.before === null && a.after === null ? <span className="text-dim">No values</span> : <details><summary className="cursor-pointer text-sm text-blue-2">Before / after</summary><div className="mt-2 min-w-[300px]"><JsonDiff before={a.before} after={a.after} /></div></details>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/audit" params={{ ...params, size: lp.get("size") }} />
    </>
  );
}
