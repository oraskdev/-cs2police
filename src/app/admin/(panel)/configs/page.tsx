import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { listQueue, listReports } from "@/lib/config-library/server";
import { LIBRARY_STATUSES, REPORT_LABEL, STATUS_LABEL, TYPE_LABEL, type LibraryStatus, type LibraryType, type ReportReason } from "@/lib/config-library/constants";
import type { Finding } from "@/lib/config-library/shared";
import { ActionButton } from "@/components/admin/ActionButton";
import { Card, Empty, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Config library moderation" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const tone = (s: string) => (s === "pending" ? "badge-warn" : s === "approved" ? "badge-ok" : "");

export default async function ConfigModerationPage({ searchParams }: { searchParams: SP }) {
  const { user } = await adminPage("feedback.read");
  const sp = await searchParams;
  const lp = listParams(sp, 20);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const status = (LIBRARY_STATUSES as readonly string[]).includes(g("status")) ? g("status") : g("status") === "all" ? undefined : "pending";
  const [queue, reports] = await Promise.all([listQueue({ status, page: lp.page, size: lp.size }).catch(() => null), listReports().catch(() => null)]);
  const mod = can(user.role, "feedback.moderate");
  const noMod = mod ? undefined : "Requires the feedback.moderate permission.";
  const base = "/admin/configs";

  return (
    <>
      <PageHead title="Config library moderation" lead="Every publish is validated automatically: configs with cheat-protected commands, multi-action or null-bind scripts, looping aliases, links or HTML are refused outright. Clean configs are published automatically; anything flagged waits here. Rejecting or removing needs a reason, which the creator sees. Unpublishing never touches the creator's vault copy." actions={<Link href="/configs" className="btn btn-ghost btn-sm">Public library →</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Waiting for review" value={queue ? queue.byStatus.pending ?? 0 : null} href={`${base}?status=pending`} />
        <Kpi label="Published" value={queue ? queue.byStatus.approved ?? 0 : null} href={`${base}?status=approved`} />
        <Kpi label="Open reports" value={queue ? queue.openReports : null} href={`${base}#reports`} />
        <Kpi label="Removed / rejected" value={queue ? (queue.byStatus.removed ?? 0) + (queue.byStatus.rejected ?? 0) : null} href={`${base}?status=removed`} />
      </div>

      <Card title="Open abuse reports">
        <div id="reports" />
        {reports === null ? <p className="text-sm text-mute">Reports could not be loaded.</p> : reports.length === 0 ? <p className="text-sm text-mute">No open reports.</p> : (
          <ul className="grid gap-2">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="badge badge-warn">{REPORT_LABEL[r.reason as ReportReason] ?? r.reason}</span>
                <Link className="text-blue-2 hover:underline" href={`/configs/${r.config.slug}`}>{r.config.title}</Link>
                <span className="text-mute">({r.config.status}) · {fmtDT(r.createdAt)}</span>
                {r.message && <span className="w-full whitespace-pre-wrap break-words text-mute">{r.message}</span>}
                <ActionButton small label="Mark resolved" url={`/api/admin/configs/reports/${r.id}`} payload={{ action: "resolve" }} fields={[{ name: "reason", label: "Note (optional)" }]} disabled={!mod} disabledReason={noMod} />
                <ActionButton small label="Dismiss" url={`/api/admin/configs/reports/${r.id}`} payload={{ action: "dismiss" }} fields={[{ name: "reason", label: "Why (optional)" }]} disabled={!mod} disabledReason={noMod} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <nav aria-label="Filter by status" className="my-4 flex flex-wrap gap-2 text-sm">
        {[...LIBRARY_STATUSES, "all"].map((s) => (
          <Link key={s} href={`${base}?status=${s}`} className={`btn btn-sm ${(status ?? "all") === s ? "btn-primary" : "btn-ghost"}`} aria-current={(status ?? "all") === s ? "page" : undefined}>
            {s === "all" ? "All" : STATUS_LABEL[s as LibraryStatus]}{queue && s !== "all" ? ` (${queue.byStatus[s] ?? 0})` : ""}
          </Link>
        ))}
      </nav>

      {queue === null ? <Empty>The library could not be loaded from the database. This is an error, not an empty queue.</Empty> : queue.rows.length === 0 ? <Empty>No configs with this status.</Empty> : (
        <ul className="grid gap-3">
          {queue.rows.map((c) => {
            const api = `/api/admin/configs/${c.id}`;
            const findings = (c.findings as unknown as Finding[]) ?? [];
            return (
              <li key={c.id} className="panel p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
                  <span className={`badge ${tone(c.status)}`}>{STATUS_LABEL[c.status as LibraryStatus] ?? c.status}</span>
                  <span className="badge">{TYPE_LABEL[c.type as LibraryType] ?? c.type}</span>
                  <span>Submitted {fmtDT(c.createdAt)}</span>
                  <span>· by <Link className="text-blue-2 hover:underline" href={`/admin/users/${c.user.id}`}>{c.user.personaName}</Link>{c.anonymous ? " (shown as anonymous)" : ""}</span>
                  {c._count.reports > 0 && <span className="badge badge-warn">{c._count.reports} open report{c._count.reports === 1 ? "" : "s"}</span>}
                  <span>· {c.ratingCount} ratings · {c.copyCount} copies</span>
                </div>
                <h2 className="mt-2 break-words font-semibold text-silver"><Link className="hover:underline" href={`/configs/${c.slug}`}>{c.title}</Link></h2>
                {c.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-mute">{c.description}</p>}
                {findings.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs">{findings.map((f) => <li key={f.code} className={f.severity === "review" ? "text-amber-200" : "text-mute"}>{f.severity}: {f.message}</li>)}</ul>}
                <details className="mt-2"><summary className="cursor-pointer text-sm text-blue-2">Config text</summary><pre className="mono mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-xs">{c.text}</pre></details>
                {c.moderationReason && <p className="mt-2 text-xs text-mute"><span className="font-semibold">Moderator note:</span> {c.moderationReason}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {["pending", "rejected", "removed"].includes(c.status) && <ActionButton small tone="primary" label="Approve" url={api} payload={{ action: "approve" }} confirm="Publish this config in the public library?" disabled={!mod} disabledReason={noMod} />}
                  {c.status === "pending" && <ActionButton small label="Reject" url={api} payload={{ action: "reject" }} fields={[{ name: "reason", label: "Reason (the creator sees it)", required: true }]} disabled={!mod} disabledReason={noMod} />}
                  {["approved", "pending"].includes(c.status) && <ActionButton small tone="danger" label="Unpublish" url={api} payload={{ action: "remove" }} fields={[{ name: "reason", label: "Reason (the creator sees it)", required: true }]} disabled={!mod} disabledReason={noMod} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {queue && <Pager page={lp.page} size={lp.size} total={queue.total} base={base} params={{ status: status ?? "all", size: g("size") }} />}
    </>
  );
}
