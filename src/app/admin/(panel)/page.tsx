import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can, type Permission } from "@/lib/rbac";
import { db } from "@/lib/db";
import { SIMULATION_CLICK_EVENT, TRACKED_LOOKUP_EVENT } from "@/lib/steam/tracked-profile";
import { env } from "@/lib/env";
import { getAllSettings } from "@/lib/settings";
import { REALTIME_WINDOW_MIN, realtimeVisitors } from "@/lib/admin/analytics";
import { SETTING_META, fmtAge, workerHeartbeat } from "@/lib/admin/ops";
import { Card, Kpi, PageHead, fmtDT, usd } from "@/components/admin/ui";

export const metadata = { title: "Overview" };

const PENDING = ["CREATED", "INVOICED", "WAITING", "CONFIRMING", "PARTIALLY_PAID"] as const;
const LIVE_SESSION_MIN = 15;

/** A failed query renders as "Unavailable" (null) — never as zero. */
const safe = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export default async function AdminOverview() {
  const { user } = await adminPage("admin.access");
  const has = (p: Permission) => can(user.role, p);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const d7 = new Date(now.getTime() - 7 * 86400_000), d30 = new Date(now.getTime() - 30 * 86400_000), d1 = new Date(now.getTime() - 86400_000);
  const skip = Promise.resolve(null);
  const usersAgg = has("users.read_aggregate") || has("users.read");

  const [usersTotal, usersNew, liveSessions, suspended, openTickets, casesToday, revenue, pendingOrders, rt, review, dead, errors, heartbeat, settings, simulationTotal, simulationToday, trackedTotal, trackedToday] = await Promise.all([
    usersAgg ? safe(db.user.count({ where: { state: { not: "DELETED" } } })) : skip,
    usersAgg ? safe(db.user.count({ where: { createdAt: { gte: d7 } } })) : skip,
    usersAgg ? safe(db.session.count({ where: { revokedAt: null, expiresAt: { gt: now }, lastSeenAt: { gte: new Date(now.getTime() - LIVE_SESSION_MIN * 60_000) } } })) : skip,
    has("users.read") ? safe(db.user.count({ where: { state: "SUSPENDED" } })) : skip,
    has("support.read") ? safe(db.ticket.count({ where: { status: "OPEN" } })) : skip,
    has("cases.read") ? safe(db.case.count({ where: { createdAt: { gte: new Date(`${today}T00:00:00Z`) } } })) : skip,
    has("finance.read") ? safe(db.order.aggregate({ where: { status: "CONFIRMED", confirmedAt: { gte: d30 } }, _sum: { priceUsdCents: true }, _count: { _all: true } })) : skip,
    has("finance.read") ? safe(db.order.count({ where: { status: { in: [...PENDING] } } })) : skip,
    has("analytics.read") ? safe(realtimeVisitors(undefined, now)) : skip,
    has("content.read") ? safe(db.contentItem.count({ where: { status: "REVIEW" } })) : skip,
    has("jobs.read") ? safe(db.job.count({ where: { status: "DEAD" } })) : skip,
    has("system.read") ? safe(db.errorLog.count({ where: { ts: { gte: d1 } } })) : skip,
    safe(workerHeartbeat(now.getTime())),
    has("settings.read") ? safe(getAllSettings()) : skip,
    has("analytics.read") ? safe(db.event.count({ where: { name: SIMULATION_CLICK_EVENT } })) : skip,
    has("analytics.read") ? safe(db.event.count({ where: { name: SIMULATION_CLICK_EVENT, ts: { gte: new Date(`${today}T00:00:00Z`) } } })) : skip,
    has("analytics.read") ? safe(db.event.count({ where: { name: TRACKED_LOOKUP_EVENT } })) : skip,
    has("analytics.read") ? safe(db.event.count({ where: { name: TRACKED_LOOKUP_EVENT, ts: { gte: new Date(`${today}T00:00:00Z`) } } })) : skip,
  ]);
  const usersHref = (q: string) => (has("users.read") ? `/admin/users?${q}` : "/admin/users/metrics");
  const flagsOff = settings ? Object.keys(settings).filter((k) => k.startsWith("flag.") && settings[k] === false && k !== "flag.maintenance" && k !== "flag.jobs_paused") : [];
  const emergencyOn = settings ? ["flag.maintenance", "flag.jobs_paused"].filter((k) => settings[k] === true) : [];
  const label = (k: string) => (k in SETTING_META ? SETTING_META[k as keyof typeof SETTING_META].label : k);
  const cards = [usersAgg, has("support.read"), has("cases.read"), has("finance.read"), has("analytics.read"), has("content.read"), has("jobs.read"), has("system.read")].some(Boolean);

  return (
    <>
      <PageHead title="Overview" lead={`Signed in as ${user.personaName} (${user.role.replace("_", " ")}). You see the areas your role can access; every card opens the underlying records.`} />

      {emergencyOn.length > 0 && (
        <p role="alert" className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]">
          <strong>Emergency switch active:</strong> {emergencyOn.map(label).join(" · ")}. <Link className="underline" href="/admin/settings#flags">Review in settings</Link>
        </p>
      )}

      {cards ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {usersAgg && <Kpi label="Users" value={usersTotal} href={has("users.read") ? "/admin/users" : "/admin/users/metrics"} sub="Excluding deleted accounts" />}
          {usersAgg && <Kpi label="New users (7 days)" value={usersNew} href={usersHref("new=7")} />}
          {usersAgg && <Kpi label="Live sessions" value={liveSessions} href={usersHref("live=1")} sub={`Signed-in sessions seen in the last ${LIVE_SESSION_MIN} min`} />}
          {has("users.read") && <Kpi label="Suspended users" value={suspended} href="/admin/users?state=SUSPENDED" />}
          {has("support.read") && <Kpi label="Open tickets" value={openTickets} href="/admin/support?status=OPEN" />}
          {has("cases.read") && <Kpi label="Cases prepared today" value={casesToday} href={`/admin/cases?from=${today}`} sub="Since 00:00 UTC" />}
          {has("finance.read") && <Kpi label="Confirmed revenue (30 days)" value={revenue ? usd(revenue._sum.priceUsdCents ?? 0) : null} href="/admin/finance/orders?status=CONFIRMED" sub={revenue ? `${revenue._count._all} confirmed order${revenue._count._all === 1 ? "" : "s"} · list price in USD` : undefined} />}
          {has("finance.read") && <Kpi label="Pending orders" value={pendingOrders} href="/admin/finance/orders?status=PENDING" sub="Created, invoiced or awaiting confirmation" />}
          {has("analytics.read") && <Kpi label="Report simulation clicks" value={simulationTotal} href="/admin/analytics#reporting-activity" sub={`${simulationToday ?? "Unavailable"} today (UTC) · retained events, not Steam reports`} />}
          {has("analytics.read") && <Kpi label="ChutmarikaIL lookups" value={trackedTotal} href="/admin/analytics#reporting-activity" sub={`${trackedToday ?? "Unavailable"} today (UTC) · successful lookup requests, not unique people`} />}
          {has("analytics.read") && <Kpi label="Real-time visitors" value={rt} href="/admin/analytics?range=today" sub={`Active window: ${REALTIME_WINDOW_MIN} min · bots and staff excluded`} />}
          {has("content.read") && <Kpi label="Content awaiting review" value={review} href="/admin/content?status=REVIEW" />}
          {has("jobs.read") && <Kpi label="Dead-letter jobs" value={dead} href="/admin/jobs?status=DEAD" />}
          {has("system.read") && <Kpi label="Errors (last 24 h)" value={errors} href="/admin/system#errors" sub="All kinds in the error log" />}
        </div>
      ) : <p className="text-sm text-mute">Your role has no dashboard cards. Use the menu to open the areas you can access.</p>}

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <Card title="Deployment & worker">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs uppercase tracking-wider text-dim">Deployed commit</dt><dd className="mono break-all">{env.commit === "dev" ? "dev (no commit id in this environment)" : env.commit.slice(0, 12)}</dd></div>
            <div><dt className="text-xs uppercase tracking-wider text-dim">Worker heartbeat</dt>
              <dd>{heartbeat === null ? <span className="badge badge-danger">No heartbeat recorded</span> : <><span className={`badge ${heartbeat.stale ? "badge-danger" : "badge-ok"}`}>{heartbeat.stale ? "Stale" : "Alive"}</span> <span className="text-mute">{fmtAge(heartbeat.ageSec)} ago ({fmtDT(heartbeat.at)})</span></>}</dd></div>
          </dl>
          <p className="mt-3 flex flex-wrap gap-2">
            {has("jobs.read") && <Link className="btn btn-ghost btn-sm" href="/admin/jobs">Jobs & workers</Link>}
            {has("system.read") && <Link className="btn btn-ghost btn-sm" href="/admin/system">System health</Link>}
          </p>
        </Card>
        {has("settings.read") && (
          <Card title="Feature flags that are OFF" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/settings#flags">All flags →</Link>}>
            {settings === null ? <p className="text-sm text-mute">Unavailable — settings could not be loaded.</p> : flagsOff.length === 0 ? <p className="text-sm text-mute">Every feature flag is on.</p> : (
              <ul className="divide-y divide-line">
                {flagsOff.map((k) => (
                  <li key={k} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0"><span className="font-semibold">{label(k)}</span><span className="mono block break-all text-xs text-dim">{k}</span></span>
                    <Link className="btn btn-ghost btn-sm" href={`/admin/settings#set-${k}`}>Open in settings</Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
