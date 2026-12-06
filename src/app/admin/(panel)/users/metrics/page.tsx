import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { flag } from "@/lib/settings";
import { userMetrics } from "@/lib/admin/users";
import { Card, Empty, Kpi, PageHead } from "@/components/admin/ui";

export const metadata = { title: "User metrics" };

const pct = (n: number, d: number) => (d === 0 ? null : (n / d) * 100);
const pctText = (v: number | null) => (v === null ? "n/a" : `${v.toFixed(1)}%`);

/** Horizontal bar: the number is always printed next to it, so meaning never depends on colour or length alone. */
function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const w = max > 0 ? Math.max(value > 0 ? 2 : 0, (value / max) * 100) : 0;
  return (
    <svg role="img" aria-label={label} viewBox="0 0 100 8" preserveAspectRatio="none" className="h-2.5 w-full min-w-[80px] rounded bg-ink">
      <rect x="0" y="0" width={w} height="8" rx="1" fill="var(--color-blue)" />
    </svg>
  );
}

/** A figure that links to its underlying records when the viewer may open them. */
function N({ n, href, on }: { n: number; href: string; on: boolean }) {
  return on ? <Link href={href} className="text-blue-2 underline underline-offset-2">{n.toLocaleString("en-US")}</Link> : <>{n.toLocaleString("en-US")}</>;
}

export default async function UserMetricsPage() {
  const { user } = await adminPage("users.read_aggregate");
  const [m, analyticsOn] = await Promise.all([userMetrics(8), flag("flag.analytics")]);
  const canList = can(user.role, "users.read");
  const canSpend = canList && can(user.role, "finance.read");
  const L = (href: string, on = canList) => (on ? href : "/admin/users/metrics");
  const maxCohort = Math.max(0, ...m.cohorts.map((c) => c.size));
  const maxTool = Math.max(0, ...m.tools.map((t) => t.count));

  return (
    <>
      <PageHead title="User metrics" lead="Aggregates computed live from account, case, order and event records. Nothing here is estimated unless it is labelled as an approximation." />
      {!canList && <p className="mb-4 text-sm text-mute">Your role can see aggregates only. Links to individual user records are not available.</p>}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Total users" value={m.total} href={L("/admin/users")} sub={`All accounts, including ${m.deleted.toLocaleString("en-US")} deleted`} />
        <Kpi label="Active (30 days)" value={m.active30} href={L("/admin/users?activeDays=30")} sub="By last-activity time" />
        <Kpi label="New (7 days)" value={m.new7} href={L("/admin/users?new=7")} />
        <Kpi label="New (30 days)" value={m.new30} href={L("/admin/users?new=30")} />
        <Kpi label="Returning users" value={m.returning} approx href={L("/admin/users?returning=1")} sub="Last active 1+ day after sign-up" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Conversion">
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Conversion of all accounts</caption>
              <thead><tr><th scope="col">Step</th><th scope="col">Users</th><th scope="col">Share of all users</th><th scope="col">Visual</th></tr></thead>
              <tbody>
                <tr><th scope="row" className="!normal-case !tracking-normal">Signed up</th><td className="mono"><N n={m.total} href="/admin/users" on={canList} /></td><td className="mono">{m.total === 0 ? "n/a" : "100.0%"}</td><td><Bar value={m.total} max={m.total} label={`${m.total} users signed up`} /></td></tr>
                <tr><th scope="row" className="!normal-case !tracking-normal">Prepared at least one case</th><td className="mono"><N n={m.withCase} href="/admin/users?minCases=1" on={canList} /></td><td className="mono">{pctText(pct(m.withCase, m.total))}</td><td><Bar value={m.withCase} max={m.total} label={`${m.withCase} of ${m.total} users prepared a case`} /></td></tr>
                <tr><th scope="row" className="!normal-case !tracking-normal">Has a confirmed order</th><td className="mono"><N n={m.withOrder} href="/admin/users?minSpend=0.01" on={canSpend} /></td><td className="mono">{pctText(pct(m.withOrder, m.total))}</td><td><Bar value={m.withOrder} max={m.total} label={`${m.withOrder} of ${m.total} users have a confirmed order`} /></td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint">“n/a” means there are no users yet, so a share cannot be computed. Deleted accounts stay in the total but their cases were removed, so they no longer count as having prepared a case.</p>
        </Card>

        <Card title="Churn proxy">
          <p className="mono text-3xl font-bold text-silver"><N n={m.churn} href="/admin/users?inactiveDays=30" on={canList} /></p>
          <p className="mt-1 text-sm text-mute">Active-state accounts with no recorded activity in the last 30 days (or none at all){m.total > 0 ? ` — ${pctText(pct(m.churn, m.total))} of all users` : ""}.</p>
          <p className="hint">This is a proxy, not true churn: the service has no subscription, so “churned” only means “not seen recently”. Activity time is updated at most every five minutes while a signed-in user browses.</p>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Weekly sign-up cohorts and retention (approximation)">
          {m.cohorts.every((c) => c.size === 0) ? <Empty>No sign-ups in the last 8 weeks, so there are no cohorts to show.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Sign-up cohorts by week (UTC, Monday start) with the share of each cohort last seen in week N or later</caption>
                <thead>
                  <tr><th scope="col">Cohort week</th><th scope="col">Sign-ups</th><th scope="col">Visual</th>{m.cohorts[0].retained.map((_, k) => <th key={k} scope="col">Week +{k + 1}</th>)}</tr>
                </thead>
                <tbody>
                  {m.cohorts.map((c) => (
                    <tr key={c.week}>
                      <th scope="row" className="mono whitespace-nowrap !normal-case !tracking-normal">{c.week}</th>
                      <td className="mono"><N n={c.size} href={`/admin/users?from=${c.week}&to=${c.weekEnd}`} on={canList} /></td>
                      <td className="min-w-[110px]"><Bar value={c.size} max={maxCohort} label={`${c.size} sign-ups in the week of ${c.week}`} /></td>
                      {c.retained.map((r, k) => <td key={k} className="mono whitespace-nowrap">{r === null ? <span className="text-dim" title={c.size === 0 ? "Empty cohort" : "This week has not started yet"}>—</span> : `${(r * 100).toFixed(0)}%`}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint">Approximation based on last-activity timestamps: “Week +N” is the share of the cohort whose most recent activity falls in the Nth week after sign-up or later. Only the latest activity time is stored per account, so a user who returned in week 2 and again in week 5 counts for every week up to 5, and gaps in between cannot be seen. “—” means not available (the week has not started, or the cohort is empty); “0%” means nobody was seen.</p>
        </Card>
      </div>

      <div className="mt-4">
        <Card title="Activity by tool (last 30 days)">
          {m.tools.length === 0 ? (
            analyticsOn
              ? <Empty>0 tool completions were recorded in the last 30 days.</Empty>
              : <Empty>Unavailable: analytics collection is switched off (flag.analytics), and no events were recorded in the last 30 days.</Empty>
          ) : (
            <>
              {!analyticsOn && <p role="status" className="mb-2 text-sm text-warn">Analytics collection is currently switched off, so these counts stopped growing when it was disabled.</p>}
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Completed tool runs (tool_complete events) by tool, last 30 days, top 25</caption>
                  <thead><tr><th scope="col">Tool</th><th scope="col">Completions</th><th scope="col">Visual</th></tr></thead>
                  <tbody>
                    {m.tools.map((t) => (
                      <tr key={t.tool}>
                        <th scope="row" className="mono !normal-case !tracking-normal">{t.tool}</th>
                        <td className="mono">{t.count.toLocaleString("en-US")}</td>
                        <td className="w-1/2 min-w-[120px]"><Bar value={t.count} max={maxTool} label={`${t.count} completions of ${t.tool}`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="hint">Counts are anonymous “tool_complete” events from all visitors (signed in or not); they are not linked to user accounts, so there are no per-user records to open.</p>
        </Card>
      </div>
    </>
  );
}
