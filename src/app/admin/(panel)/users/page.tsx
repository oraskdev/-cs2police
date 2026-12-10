import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { listUsers, parseUserFilters, userKpis, ROLES, USER_STATES, USER_FILTER_KEYS } from "@/lib/admin/users";
import { Empty, F, FilterBar, Kpi, PageHead, Pager } from "@/components/admin/ui";
import { UsersTable } from "@/components/admin/users/UsersTable";
import { DownloadButton } from "@/components/admin/users/DownloadButton";

export const metadata = { title: "Users" };

type SP = Record<string, string | string[] | undefined>;

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await adminPage("users.read");
  const sp = await searchParams;
  const lp = listParams(sp);
  const finance = can(user.role, "finance.read");
  const filters = parseUserFilters(lp.get, finance);
  const [{ rows, total, capped }, kpi] = await Promise.all([listUsers(filters, lp, lp.get("sort")), userKpis()]);
  const v = (k: string) => lp.get(k) ?? "";
  const params: Record<string, string | undefined> = Object.fromEntries(USER_FILTER_KEYS.map((k) => [k, lp.get(k) || undefined]));
  const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  const advancedCount = USER_FILTER_KEYS.filter((k) => !["q", "role", "state", "sort"].includes(k) && (finance || k !== "minSpend") && v(k)).length;
  const filtered = qs.length > 0;

  return (
    <>
      <PageHead
        title="Users"
        lead="Every account that has signed in with Steam. Filters live in the URL, so any view can be bookmarked or shared with other staff."
        actions={<>
          {can(user.role, "users.read_aggregate") && <Link href="/admin/users/metrics" className="btn btn-ghost btn-sm">User metrics</Link>}
          {can(user.role, "users.export") && <DownloadButton url={`/api/admin/users/export${qs ? `?${qs}` : ""}`} label={filtered ? "Export filtered CSV" : "Export CSV"} />}
        </>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total users" value={kpi.total} href="/admin/users" sub="All accounts, any state" />
        <Kpi label="New (7 days)" value={kpi.new7} href="/admin/users?new=7" />
        <Kpi label="Active (30 days)" value={kpi.active30} href="/admin/users?activeDays=30" sub="By last-activity time" />
        <Kpi label="Live sessions now" value={kpi.live} href="/admin/users?live=1" sub="Users seen in the last 5 min" />
        <Kpi label="Suspended" value={kpi.suspended} href="/admin/users?state=SUSPENDED" />
        <Kpi label="Premium" value={kpi.premium} href="/admin/users?premium=yes" sub="Active entitlement" />
      </div>

      <FilterBar action="/admin/users">
        <F label="Search" name="q"><input id="f-q" name="q" className="input" defaultValue={v("q")} placeholder="ID, SteamID, name, verified email" /></F>
        <F label="Role" name="role"><select id="f-role" name="role" className="select" defaultValue={v("role")}><option value="">Any</option>{ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}</select></F>
        <F label="State" name="state"><select id="f-state" name="state" className="select" defaultValue={v("state")}><option value="">Any</option>{USER_STATES.map((s) => <option key={s} value={s}>{s}</option>)}</select></F>
        <F label="Sort" name="sort"><select id="f-sort" name="sort" className="select" defaultValue={v("sort")}><option value="">Newest sign-up</option><option value="oldest">Oldest sign-up</option><option value="active">Recently active</option></select></F>
        <details className="col-span-full border-t border-line pt-2" open={advancedCount > 0}>
          <summary className="cursor-pointer py-2 text-sm font-semibold text-blue-2">More filters{advancedCount > 0 && ` (${advancedCount} active)`}</summary>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <F label="Signed up from" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={v("from")} /></F>
            <F label="Signed up to" name="to"><input id="f-to" name="to" type="date" className="input" defaultValue={v("to")} /></F>
            <F label="Active from" name="activeFrom"><input id="f-activeFrom" name="activeFrom" type="date" className="input" defaultValue={v("activeFrom")} /></F>
            <F label="Active to" name="activeTo"><input id="f-activeTo" name="activeTo" type="date" className="input" defaultValue={v("activeTo")} /></F>
            <F label="Locale" name="locale"><input id="f-locale" name="locale" className="input" defaultValue={v("locale")} placeholder="en" maxLength={10} /></F>
            <F label="Country" name="country"><input id="f-country" name="country" className="input" defaultValue={v("country")} placeholder="2-letter code" maxLength={2} /></F>
            <F label="Premium" name="premium"><select id="f-premium" name="premium" className="select" defaultValue={v("premium")}><option value="">Any</option><option value="yes">Has active entitlement</option><option value="no">No active entitlement</option></select></F>
            {finance && <F label="Min spend (USD)" name="minSpend"><input id="f-minSpend" name="minSpend" type="number" min="0" step="0.01" className="input" defaultValue={v("minSpend")} /></F>}
            <F label="Min cases" name="minCases"><input id="f-minCases" name="minCases" type="number" min="0" step="1" className="input" defaultValue={v("minCases")} /></F>
            <F label="Risk flag" name="flag"><input id="f-flag" name="flag" className="input" defaultValue={v("flag")} placeholder="flag name, or: any" maxLength={40} /></F>
            <F label="Acquisition channel" name="channel"><input id="f-channel" name="channel" className="input" defaultValue={v("channel")} maxLength={60} /></F>
            <F label="Live sessions" name="live"><select id="f-live" name="live" className="select" defaultValue={v("live")}><option value="">Any</option><option value="1">Live now (5 min)</option></select></F>
            <F label="New in last N days" name="new"><input id="f-new" name="new" type="number" min="0" step="1" className="input" defaultValue={v("new")} /></F>
            <F label="Active in last N days" name="activeDays"><input id="f-activeDays" name="activeDays" type="number" min="0" step="1" className="input" defaultValue={v("activeDays")} /></F>
            <F label="Inactive for N+ days" name="inactiveDays"><input id="f-inactiveDays" name="inactiveDays" type="number" min="0" step="1" className="input" defaultValue={v("inactiveDays")} /></F>
            <F label="Returning" name="returning"><select id="f-returning" name="returning" className="select" defaultValue={v("returning")}><option value="">Any</option><option value="1">Active 1+ day after sign-up</option></select></F>
          </div>
        </details>
      </FilterBar>

      {capped && <p role="status" className="mb-3 text-sm text-warn">An aggregate filter (spend, case count or returning) matched more than 10,000 accounts; only the first 10,000 are considered. Add another filter to narrow the result.</p>}

      {rows.length === 0 ? (
        <Empty>{filtered ? "No users match these filters." : "No users have signed in yet."}</Empty>
      ) : (
        <UsersTable rows={rows.map((r) => ({ ...r, verifiedEmail: null, spendCents: finance ? r.spendCents : 0 }))} canBulk={can(user.role, "users.bulk")} showSpend={finance} />
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/users" params={{ ...params, size: lp.get("size") }} />
    </>
  );
}
