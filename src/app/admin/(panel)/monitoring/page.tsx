import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { env } from "@/lib/env";
import { monitoringSnapshot } from "@/lib/admin/safety";
import { ResultAction } from "@/components/admin/finance/ResultAction";
import { Card, Empty, Kpi, PageHead, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Ban monitoring" };

const NA = <span className="text-mute">Unavailable</span>;
function ago(d: Date | null | undefined, now: Date): string {
  if (!d) return "never";
  const m = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60_000));
  return m < 1 ? "under a minute ago" : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
const jobTone = (s: string) => (s === "DONE" ? "badge-ok" : s === "DEAD" ? "badge-danger" : s === "RUNNING" ? "badge-blue" : "badge-warn");
function resultText(r: unknown): string {
  if (!r || typeof r !== "object") return "—";
  const o = r as Record<string, unknown>;
  if (typeof o.skipped === "string") return `Skipped: ${o.skipped}`;
  if (typeof o.checked === "number") return `${o.checked} account${o.checked === 1 ? "" : "s"} checked, ${Number(o.changed ?? 0)} with a changed public record`;
  return JSON.stringify(o).slice(0, 120);
}
function changeText(ch: unknown): string {
  if (!ch || typeof ch !== "object") return "—";
  const L: Record<string, string> = { vac: "VAC bans", game: "Game bans", community: "Community ban", economy: "Economy ban" };
  return Object.entries(ch as Record<string, { from?: unknown; to?: unknown }>).map(([k, v]) => `${L[k] ?? k}: ${String(v?.from)} → ${String(v?.to)}`).join("; ") || "—";
}

export default async function MonitoringPage() {
  const { user } = await adminPage("monitoring.read");
  const s = await monitoringSnapshot();
  const canRun = can(user.role, "jobs.manage");
  const hb = s.heartbeat;
  const st = s.settings;
  const blocked = !canRun ? "Requires the jobs.manage permission (Admin or Owner)."
    : st?.jobsPaused ? "Jobs are paused (flag.jobs_paused). Resume them in Settings first."
    : hb && !hb.alive ? "No worker heartbeat: a queued poll would not run. Check the worker first."
    : undefined;
  const chans = s.notifications ? [...new Set(s.notifications.map((n) => n.channel))].sort() : [];
  const stats = [...new Set([...(s.notifications ?? []).map((n) => n.status), "PENDING", "SENT", "FAILED"])].sort();
  const cell = (list: typeof s.notifications, ch: string, status: string) => list?.find((n) => n.channel === ch && n.status === status)?.count ?? 0;
  const failedTotal = s.notifications ? s.notifications.filter((n) => n.status === "FAILED").reduce((a, n) => a + n.count, 0) : null;
  const here = "/admin/monitoring";

  return (
    <>
      <PageHead
        title="Ban monitoring"
        lead="Health of the slow poll that re-reads public Steam ban records for watched accounts. It records what Steam publishes; it never knows the game, the reason, or whether any report was involved."
        actions={<ResultAction label="Run poll now" url="/api/admin/monitoring/poll" confirm="Queue one watchlist poll now? Only accounts that are due are re-read. Repeated clicks within the same minute queue nothing extra." small disabled={!!blocked} disabledReason={blocked} />}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Watch items" value={s.items?.total ?? null} href={`${here}#items`} />
        <Kpi label="Free" value={s.items?.free ?? null} href={`${here}#items`} sub={st ? `Max ${st.watchlistMax} per user` : undefined} />
        <Kpi label="Enhanced" value={s.items?.enhanced ?? null} href={`${here}#items`} sub={st ? `${st.monitoringDays}-day monitoring` : undefined} />
        <Kpi label="Overdue for polling" value={s.overdue} href={`${here}#freshness`} sub={st ? `Older than ${st.pollMinutes} min` : undefined} />
        <Kpi label="Changes seen (24h)" value={s.observations24h} href={`${here}#observations`} sub="Public record changes" />
        <Kpi label="Failed notifications" value={failedTotal} href={`${here}#failed`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Worker & schedule">
          <dl className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Worker heartbeat</dt><dd>{hb === null ? NA : hb.at === null ? <span className="badge badge-danger">Never reported</span> : <><span className={`badge ${hb.alive ? "badge-ok" : "badge-danger"}`}>{hb.alive ? "Alive" : "Stale"}</span> <span className="text-mute">{ago(hb.at, s.now)} · {fmtDT(hb.at)}{hb.id ? ` · ${hb.id}` : ""}</span></>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Poll schedule</dt><dd>{s.schedule === null ? <span className="text-mute">No schedule row yet (created when the worker first starts)</span> : <>{s.schedule.enabled ? <span className="badge badge-ok">Enabled</span> : <span className="badge badge-warn">Disabled</span>} <span className="text-mute">every {Math.round(s.schedule.intervalSec / 60)} min · last {fmtDT(s.schedule.lastRunAt)} · next {fmtDT(s.schedule.nextRunAt)}</span></>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Watchlist feature</dt><dd>{st === null ? NA : st.watchlistEnabled ? <span className="badge badge-ok">On</span> : <span className="badge badge-warn">Off: polls are skipped</span>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Job processing</dt><dd>{st === null ? NA : st.jobsPaused ? <span className="badge badge-warn">Paused</span> : <span className="badge badge-ok">Running</span>}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Steam Web API key</dt><dd>{env.steamApiKey ? <span className="badge badge-ok">Configured</span> : <span className="badge badge-danger">Missing: polls are skipped</span>}</dd></div>
          </dl>
          {can(user.role, "jobs.read") && <p className="mt-3 text-sm"><Link className="text-blue-2 hover:underline" href="/admin/jobs?type=watchlist.poll">Open jobs &amp; workers →</Link></p>}
        </Card>

        <section id="freshness" className="scroll-mt-20">
          <Card title="Source freshness">
            <dl className="grid gap-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Oldest check among watched accounts</dt><dd>{s.oldest === null && s.items === null ? NA : s.oldest ? <>{fmtDT(s.oldest)} <span className="text-mute">({ago(s.oldest, s.now)})</span></> : <span className="text-mute">No account has been checked yet</span>}</dd></div>
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Most recent check</dt><dd>{s.newest ? <>{fmtDT(s.newest)} <span className="text-mute">({ago(s.newest, s.now)})</span></> : s.items === null ? NA : <span className="text-mute">None yet</span>}</dd></div>
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Never checked</dt><dd className="mono">{s.neverChecked ?? NA}</dd></div>
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-dim">Overdue (due at next poll)</dt><dd className="mono">{s.overdue ?? NA}{s.overdue !== null && s.items ? <span className="text-mute"> of {s.items.total}</span> : null}</dd></div>
            </dl>
            <p className="hint">An account is due when its last check is older than the poll interval. Each poll re-reads up to 300 due items, so a large backlog clears over several runs.</p>
          </Card>
        </section>
      </div>

      <section id="items" className="mt-4 scroll-mt-20">
        <Card title="Limits & retention (read-only)" actions={can(user.role, "settings.read") ? <Link className="btn btn-ghost btn-sm" href="/admin/settings">Change in Settings</Link> : <span className="text-xs text-dim">Changed by an Admin/Owner in Settings</span>}>
          {st === null ? <p className="text-sm text-mute">Unavailable: settings could not be read.</p> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Setting</th><th scope="col">Key</th><th scope="col">Value</th></tr></thead>
              <tbody>
                <tr><td>Minimum time between checks of one account</td><td className="mono text-mute">limit.watchlist_poll_minutes</td><td className="mono">{st.pollMinutes} min</td></tr>
                <tr><td>Free watchlist size per user</td><td className="mono text-mute">limit.watchlist_max</td><td className="mono">{st.watchlistMax}</td></tr>
                <tr><td>Enhanced monitoring duration</td><td className="mono text-mute">premium.monitoring_days</td><td className="mono">{st.monitoringDays} days</td></tr>
                <tr><td>Evidence retention</td><td className="mono text-mute">retention.evidence_days</td><td className="mono">{st.evidenceDays} days</td></tr>
                <tr><td>Archived case retention</td><td className="mono text-mute">retention.archived_case_days</td><td className="mono">{st.archivedCaseDays} days</td></tr>
                <tr><td>Email notifications</td><td className="mono text-mute">flag.email_notifications</td><td>{st.emailEnabled ? "On" : "Off (in-app only)"}</td></tr>
              </tbody>
            </table></div>
          )}
          {s.items && s.items.other > 0 && <p className="hint">{s.items.other} watch item(s) have a source other than free/enhanced.</p>}
        </Card>
      </section>

      <div className="mt-4">
        <Card title="Recent poll runs (watchlist.poll)">
          {s.jobs === null ? <p className="text-sm text-mute">Unavailable: the job table could not be read.</p> : s.jobs.length === 0 ? <Empty>No watchlist.poll job has been recorded yet. Finished jobs are deleted after 14 days.</Empty> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Queued</th><th scope="col">Status</th><th scope="col">Finished</th><th scope="col">Attempts</th><th scope="col">Result</th></tr></thead>
              <tbody>{s.jobs.map((j) => (
                <tr key={j.id}>
                  <td className="whitespace-nowrap text-mute">{fmtDT(j.createdAt)}</td>
                  <td><span className={`badge ${jobTone(j.status)}`}>{j.status}</span></td>
                  <td className="whitespace-nowrap text-mute">{fmtDT(j.finishedAt)}</td>
                  <td className="mono">{j.attempts}</td>
                  <td className="min-w-[220px] break-words">{j.status === "DONE" ? resultText(j.result) : j.lastError ? <span className="text-danger">{j.lastError}</span> : <span className="text-mute">{j.status === "QUEUED" ? "Waiting for the worker" : "—"}</span>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      </div>

      <section id="observations" className="mt-4 scroll-mt-20">
        <Card title="Recent public ban-record changes">
          <p className="mb-3 rounded-lg border border-line-2 bg-ink-2 p-3 text-sm text-[#cdd8ea]"><strong>No causal attribution.</strong> These are changes in what Steam publishes about an account. Steam does not disclose the game or the reason, and a change does not show that any report, case or user of this site caused it.</p>
          {s.observations === null ? <p className="text-sm text-mute">Unavailable: observations could not be read.</p> : s.observations.length === 0 ? <Empty>No change in a public ban record has been observed yet.</Empty> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th scope="col">Observed</th><th scope="col">SteamID</th><th scope="col">Change in public record</th></tr></thead>
              <tbody>{s.observations.map((o) => <tr key={o.id}><td className="whitespace-nowrap text-mute">{fmtDT(o.observedAt)}</td><td className="mono">{o.steamId}</td><td className="min-w-[220px]">{changeText(o.changes)}</td></tr>)}</tbody>
            </table></div>
          )}
        </Card>
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Notification delivery">
          {s.notifications === null ? <p className="text-sm text-mute">Unavailable: notification statistics could not be read.</p> : s.notifications.length === 0 ? <Empty>No notifications have been created yet.</Empty> : (
            <div className="table-wrap"><table className="table">
              <caption className="sr-only">Notifications by channel and status: all time, with the last 7 days in brackets</caption>
              <thead><tr><th scope="col">Channel</th>{stats.map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead>
              <tbody>{chans.map((ch) => <tr key={ch}><th scope="row" className="!normal-case !text-sm !tracking-normal !text-silver">{ch}</th>{stats.map((x) => <td key={x} className="mono">{cell(s.notifications, ch, x)} <span className="text-dim">({s.notifications7d ? cell(s.notifications7d, ch, x) : "?"})</span></td>)}</tr>)}</tbody>
            </table></div>
          )}
          <p className="hint">All time, with the last 7 days in brackets. Email is only attempted for users with a verified address who opted in; otherwise the notice is shown in their dashboard.</p>
        </Card>
        <section id="failed" className="scroll-mt-20">
          <Card title="Failed deliveries">
            {s.failed === null ? <p className="text-sm text-mute">Unavailable: failed notifications could not be read.</p> : s.failed.length === 0 ? <Empty>No failed notification deliveries.</Empty> : (
              <div className="table-wrap"><table className="table">
                <thead><tr><th scope="col">Created</th><th scope="col">Type</th><th scope="col">Channel</th><th scope="col">User</th><th scope="col">Error</th></tr></thead>
                <tbody>{s.failed.map((n) => <tr key={n.id}><td className="whitespace-nowrap text-mute">{fmtDT(n.createdAt)}</td><td className="mono">{n.type}</td><td>{n.channel}</td><td>{can(user.role, "users.read") ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${n.userId}`}>Open user</Link> : <span className="mono text-mute">{n.userId.slice(-6)}</span>}</td><td className="min-w-[200px] break-words text-danger">{n.error ? n.error.replace(/[^\s@<>]+@[^\s@<>]+/g, "[address]") : "No error text recorded"}</td></tr>)}</tbody>
              </table></div>
            )}
            <p className="hint">Latest 20. Message bodies and recipient addresses are not shown here.</p>
          </Card>
        </section>
      </div>
    </>
  );
}
