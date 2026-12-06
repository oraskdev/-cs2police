import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { JOB_STATUSES, SCHEDULE_MIN_SEC, fmtAge, fmtInterval, jobAlerts, redactSecrets } from "@/lib/admin/ops";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Jobs & workers" };

const BADGE: Record<string, string> = { QUEUED: "badge-blue", RUNNING: "badge-warn", DONE: "badge-ok", DEAD: "badge-danger", DISCARDED: "" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("jobs.read");
  const sp = await searchParams;
  const lp = listParams(sp);
  const manage = can(user.role, "jobs.manage");
  const noManage = "Requires jobs.manage";
  const status = typeof sp.status === "string" && (JOB_STATUSES as readonly string[]).includes(sp.status) ? sp.status : "";
  const type = typeof sp.type === "string" && /^[a-z0-9_.-]{1,60}$/i.test(sp.type) ? sp.type : "";
  const to = lp.to ? new Date(lp.to.getTime() + 86400_000) : undefined;
  const where: Prisma.JobWhereInput = { ...(status ? { status } : {}), ...(type ? { type } : {}), ...(lp.from || to ? { createdAt: { ...(lp.from ? { gte: lp.from } : {}), ...(to ? { lt: to } : {}) } } : {}) };
  const day = new Date(Date.now() - 86400_000);
  const [a, schedules, jobs, total, types, queued, running, done24] = await Promise.all([
    jobAlerts(),
    db.jobSchedule.findMany({ orderBy: { type: "asc" } }),
    db.job.findMany({ where, orderBy: { createdAt: "desc" }, skip: lp.skip, take: lp.take, select: { id: true, type: true, status: true, attempts: true, maxAttempts: true, runAt: true, createdAt: true, finishedAt: true, lastError: true } }),
    db.job.count({ where }),
    db.job.groupBy({ by: ["type"], _count: { _all: true }, orderBy: { type: "asc" } }),
    db.job.count({ where: { status: "QUEUED" } }),
    db.job.count({ where: { status: "RUNNING" } }),
    db.job.count({ where: { status: "DONE", finishedAt: { gte: day } } }),
  ]);
  const typeNames = [...new Set([...types.map((t) => t.type), ...schedules.map((s) => s.type)])].sort();
  const fromS = typeof sp.from === "string" && lp.from ? sp.from : "", toS = typeof sp.to === "string" && lp.to ? sp.to : "";
  return (
    <>
      <PageHead title="Jobs & workers" lead="Durable background jobs: schedules, history, the dead-letter queue and the worker heartbeat." />

      {a.alerts.length > 0 && (
        <ul className="mb-4 grid gap-2" aria-label="Alerts">
          {a.alerts.map((al) => (
            <li key={al.text} role={al.level === "danger" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${al.level === "danger" ? "border-[#7a2d3a] bg-[rgba(255,107,107,.08)] text-[#ffd4d4]" : "border-[#7a5b10] bg-[rgba(251,191,36,.08)] text-[#fde68a]"}`}>
              <strong>{al.level === "danger" ? "Problem: " : "Notice: "}</strong>{al.text}{al.href && <> <Link className="underline" href={al.href}>View</Link></>}
            </li>
          ))}
        </ul>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Queued" value={queued} href="/admin/jobs?status=QUEUED" sub={a.overdue ? `${a.overdue} overdue by 10+ min` : "None overdue"} />
        <Kpi label="Running" value={running} href="/admin/jobs?status=RUNNING" sub={a.stuck ? `${a.stuck} running 15+ min` : undefined} />
        <Kpi label="Dead-letter queue" value={a.dead} href="/admin/jobs?status=DEAD" sub="Failed after all attempts" />
        <Kpi label="Completed (24 h)" value={done24} href="/admin/jobs?status=DONE" sub="Completed jobs are kept 14 days" />
      </div>

      <div className="grid gap-4">
        <Card title="Worker">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs uppercase tracking-wider text-dim">Heartbeat</dt><dd>{a.heartbeat === null ? <span className="badge badge-danger">Never recorded</span> : <><span className={`badge ${a.heartbeat.stale ? "badge-danger" : "badge-ok"}`}>{a.heartbeat.stale ? "Stale" : "Alive"}</span> <span className="text-mute">{fmtAge(a.heartbeat.ageSec)} ago · worker <span className="mono">{a.heartbeat.id}</span></span></>}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Processing</dt><dd>{a.paused ? <span className="badge badge-warn">Paused</span> : <span className="badge badge-ok">Running</span>}</dd></div>
            </dl>
            {a.paused
              ? <ActionButton tone="primary" label="Resume all jobs" url="/api/admin/jobs/pause" payload={{ paused: false }} reason confirm="The worker starts claiming jobs and enqueuing schedules again within a few seconds." disabled={!manage} disabledReason={noManage} />
              : <ActionButton tone="danger" label="Pause all jobs" url="/api/admin/jobs/pause" payload={{ paused: true }} reason confirm="Global pause: no job is claimed and no schedule is enqueued until you resume. Jobs already running finish. Notifications, monitoring and retention all stop." disabled={!manage} disabledReason={noManage} />}
          </div>
          <p className="mt-3 text-xs text-dim">The heartbeat is written on every poll (about every 5 seconds), also while paused. It is considered stale after 2 minutes.</p>
        </Card>

        <Card title="Schedules">
          {schedules.length === 0 ? <Empty>No schedules exist yet. They are created when the worker first starts.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Job schedules</caption>
                <thead><tr><th scope="col">Job</th><th scope="col">State</th><th scope="col">Interval</th><th scope="col">Last run</th><th scope="col">Next run</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {schedules.map((s) => {
                    const api = `/api/admin/jobs/schedules/${encodeURIComponent(s.type)}`;
                    return (
                      <tr key={s.type}>
                        <td className="max-w-[300px]"><Link className="mono font-semibold text-blue-2 hover:underline" href={`/admin/jobs?type=${encodeURIComponent(s.type)}`}>{s.type}</Link><span className="block text-xs text-dim">{s.description ?? "No description"}</span></td>
                        <td>{s.enabled ? <span className="badge badge-ok">Enabled</span> : <span className="badge">Disabled</span>}</td>
                        <td className="mono whitespace-nowrap">{fmtInterval(s.intervalSec)}<span className="block text-xs text-dim">{s.intervalSec.toLocaleString("en-US")} s</span></td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(s.lastRunAt)}</td>
                        <td className="whitespace-nowrap text-mute">{s.enabled ? (a.paused ? "Paused" : fmtDT(s.nextRunAt)) : "—"}</td>
                        <td>
                          <span className="flex flex-wrap items-start gap-2">
                            <ActionButton small tone="primary" label="Run now" url={api} confirm={`Queue one ${s.type} job now? At most one manual run per minute.${a.paused ? " Jobs are paused: it will wait until you resume." : ""}`} successText="Queued (or already queued this minute)" disabled={!manage} disabledReason={noManage} />
                            <ActionButton small label="Edit interval" method="PATCH" url={api} confirm={`Current interval: ${s.intervalSec} seconds. Minimum ${SCHEDULE_MIN_SEC} seconds, maximum 30 days.`} fields={[{ name: "intervalSec", label: "Interval in seconds", type: "number", required: true, placeholder: String(s.intervalSec) }]} disabled={!manage} disabledReason={noManage} />
                            {s.enabled
                              ? <ActionButton small tone="danger" label="Disable" method="PATCH" url={api} payload={{ enabled: false }} confirm={`Stop scheduling ${s.type}? Already queued jobs still run.`} disabled={!manage} disabledReason={noManage} />
                              : <ActionButton small label="Enable" method="PATCH" url={api} payload={{ enabled: true }} disabled={!manage} disabledReason={noManage} />}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div id="history" className="scroll-mt-20">
          <Card title={status === "DEAD" ? "Dead-letter queue" : "Job history"}>
            <FilterBar action="/admin/jobs">
              <F label="Type" name="type"><select id="f-type" name="type" className="select" defaultValue={type}><option value="">All</option>{typeNames.map((t) => <option key={t}>{t}</option>)}</select></F>
              <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status}><option value="">All</option>{JOB_STATUSES.map((s) => <option key={s} value={s}>{s === "DEAD" ? "DEAD (dead-letter)" : s}</option>)}</select></F>
              <F label="Created from" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={fromS} /></F>
              <F label="Created to" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={toS} /></F>
            </FilterBar>
            {jobs.length === 0 ? <Empty>{status === "DEAD" ? "The dead-letter queue is empty." : status || type || fromS || toS ? "No jobs match these filters." : "No jobs have been recorded yet."}</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Jobs</caption>
                  <thead><tr><th scope="col">Job</th><th scope="col">Status</th><th scope="col" className="text-right">Attempts</th><th scope="col">Created</th><th scope="col">Run at / finished</th><th scope="col">Last error (redacted)</th><th scope="col">Actions</th></tr></thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id}>
                        <td><Link className="mono font-semibold text-blue-2 hover:underline" href={`/admin/jobs/${j.id}`}>{j.type}</Link><span className="mono block text-xs text-dim">{j.id}</span></td>
                        <td><span className={`badge ${BADGE[j.status] ?? ""}`}>{j.status}</span></td>
                        <td className="mono text-right">{j.attempts}/{j.maxAttempts}</td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(j.createdAt)}</td>
                        <td className="whitespace-nowrap text-mute">{j.finishedAt ? `Finished ${fmtDT(j.finishedAt)}` : `Runs ${fmtDT(j.runAt)}`}</td>
                        <td className="mono max-w-[280px] break-words text-xs text-mute">{j.lastError ? String(redactSecrets(j.lastError)).slice(0, 160) : "—"}</td>
                        <td>
                          <span className="flex flex-wrap items-start gap-2">
                            <Link className="btn btn-ghost btn-sm" href={`/admin/jobs/${j.id}`}>Detail</Link>
                            {(j.status === "DEAD" || j.status === "DISCARDED") && <ActionButton small tone="primary" label="Retry" url={`/api/admin/jobs/${j.id}`} payload={{ action: "retry" }} confirm="Re-queue this job to run now with a fresh attempt counter. Handlers are idempotent, so repeating it is safe." disabled={!manage} disabledReason={noManage} />}
                            {j.status === "DEAD" && <ActionButton small tone="danger" label="Discard" url={`/api/admin/jobs/${j.id}`} payload={{ action: "discard" }} confirm="Mark this job as discarded. It leaves the dead-letter queue; the record is kept and can still be retried." disabled={!manage} disabledReason={noManage} />}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={lp.page} size={lp.size} total={total} base="/admin/jobs" params={{ type: type || undefined, status: status || undefined, from: fromS || undefined, to: toS || undefined }} />
          </Card>
        </div>
      </div>
    </>
  );
}
