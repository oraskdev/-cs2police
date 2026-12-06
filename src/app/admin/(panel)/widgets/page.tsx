import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { getTool } from "@/tools/registry";
import { EMBEDDABLE_TOOLS } from "@/tools/embeddable";
import { adminListWidgets, adminWidgetKpis, hostLabel, type AdminWidgetFilter } from "@/lib/widgets";
import { adminListApiKeys } from "@/lib/apikeys";
import { API_V1_LIMIT_PER_DAY, API_V1_LIMIT_PER_MIN } from "@/lib/api-v1/core";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtD, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Widgets & API" };

const STATUSES = ["active7", "enabled", "disabled", "noloads"] as const;
const hostParam = (h: string) => (h === "" ? "(unknown)" : h);

export default async function WidgetsAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await adminPage("tools.manage");
  const sp = await searchParams;
  const lp = listParams(sp, 25);
  const status = (STATUSES as readonly string[]).includes(lp.get("status") ?? "") ? (lp.get("status") as AdminWidgetFilter["status"]) : "";
  const sort = lp.get("sort") === "loads" ? "loads" : "";
  const host = (lp.get("host") ?? "").trim().toLowerCase().slice(0, 100);
  const tool = EMBEDDABLE_TOOLS.some((t) => t.slug === lp.get("tool")) ? (lp.get("tool") as string) : "";
  const keyStatus = lp.get("keys") === "active" || lp.get("keys") === "revoked" ? (lp.get("keys") as "active" | "revoked") : "";
  const canSeeUsers = can(auth.user.role, "users.read");

  const [kpi, list, keys] = await Promise.all([
    adminWidgetKpis(),
    adminListWidgets({ q: lp.q, status, host, tool, sort }, { skip: lp.skip, take: lp.take }),
    adminListApiKeys({ status: keyStatus }),
  ]);
  const owner = (o: { id: string; personaName: string; steamId: string; state: string } | null, userId: string) =>
    o ? <>{canSeeUsers ? <Link className="font-semibold text-blue-2 hover:underline" href={`/admin/users/${o.id}`}>{o.personaName}</Link> : <span className="font-semibold">{o.personaName}</span>}<span className="mono block text-xs text-dim">{o.steamId}</span>{o.state !== "ACTIVE" && <span className="badge badge-warn mt-1">{o.state}</span>}</> : <span className="mono text-xs text-dim">{userId}</span>;

  return (
    <>
      <PageHead title="Widgets & API" lead="Tools embedded on other websites and developer API keys. Load counts are per day (UTC) per referring host; no visitor data is stored. Disabling a widget makes it show a link to the tool instead of the tool." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Widgets" value={kpi.widgets} href="/admin/widgets" sub={`${kpi.disabled} disabled`} />
        <Kpi label="Active in last 7 days" value={kpi.active7} href="/admin/widgets?status=active7" sub="Widgets with at least one counted load" />
        <Kpi label="Loads, last 30 days" value={kpi.loads30} href="/admin/widgets?sort=loads" sub="All widgets, counted loads only" />
        <Kpi label="Active API keys" value={keys.active} href="/admin/widgets?keys=active#keys" sub={`${keys.requestsToday.toLocaleString("en-US")} requests today (UTC)`} />
      </div>

      <div className="mb-4">
        <Card title="Top referring hosts (last 30 days)">
          {kpi.topHosts.length === 0 ? <Empty>No widget loads have been counted yet.</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Hosts that loaded widgets most often in the last 30 days</caption>
                <thead><tr><th scope="col">Referring host</th><th scope="col" className="text-right">Loads</th><th scope="col">Records</th></tr></thead>
                <tbody>{kpi.topHosts.map((h) => <tr key={hostParam(h.host)}><td className="mono break-all">{hostLabel(h.host)}</td><td className="mono text-right">{h.loads.toLocaleString("en-US")}</td><td><Link className="text-xs font-semibold text-blue-2 hover:underline" href={`/admin/widgets?host=${encodeURIComponent(hostParam(h.host))}`}>Widgets loaded from this host →</Link></td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-dim">The host comes from the browser’s Referer header and can be absent or forged. “Other hosts” collects loads beyond 50 distinct hosts per widget per day.</p>
        </Card>
      </div>

      <FilterBar action="/admin/widgets">
        <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={lp.q} placeholder="Name, W-id, domain or tool" /></F>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status}><option value="">All</option><option value="active7">Active in last 7 days</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option><option value="noloads">No loads in 30 days</option></select></F>
        <F label="Tool" name="tool"><select id="f-tool" name="tool" className="select" defaultValue={tool}><option value="">All</option>{EMBEDDABLE_TOOLS.map((t) => <option key={t.slug} value={t.slug}>{getTool(t.slug)?.name ?? t.slug}</option>)}</select></F>
        <F label="Referring host" name="host"><input id="f-host" name="host" className="input" defaultValue={host} placeholder="example.com" /></F>
        <F label="Sort" name="sort"><select id="f-sort" name="sort" className="select" defaultValue={sort}><option value="">Newest first</option><option value="loads">Most loads (30 days)</option></select></F>
      </FilterBar>

      {list.rows.length === 0 ? <Empty>{kpi.widgets === 0 ? "No widgets have been created yet." : "No widgets match these filters."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Widgets</caption>
            <thead><tr><th scope="col">Widget</th><th scope="col">Owner</th><th scope="col">Tool</th><th scope="col">Stated domain</th><th scope="col" className="text-right">Loads 7d</th><th scope="col" className="text-right">Loads 30d</th><th scope="col">Top host</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {list.rows.map((w) => (
                <tr key={w.id}>
                  <td className="min-w-[170px]"><span className="break-words font-semibold">{w.name}</span><span className="mono block text-xs text-dim">{w.publicId} · {fmtD(w.createdAt)}</span></td>
                  <td className="min-w-[150px]">{owner(w.owner, w.userId)}</td>
                  <td className="min-w-[150px]"><Link className="text-blue-2 hover:underline" href={`/${w.toolSlug}`}>{getTool(w.toolSlug)?.name ?? w.toolSlug}</Link><a className="mono block break-all text-xs text-dim hover:text-blue-2" href={`/embed/${w.toolSlug}?w=${w.publicId}`} target="_blank" rel="noopener">Open embed</a></td>
                  <td className="mono break-all text-xs">{w.siteDomain ?? <span className="text-dim">Not set</span>}</td>
                  <td className="mono text-right">{w.loads7.toLocaleString("en-US")}</td>
                  <td className="mono text-right">{w.loads30.toLocaleString("en-US")}</td>
                  <td className="mono break-all text-xs">{w.topHost ? <Link className="text-blue-2 hover:underline" href={`/admin/widgets?host=${encodeURIComponent(w.topHost)}`}>{w.topHost}</Link> : <span className="text-dim">—</span>}</td>
                  <td className="min-w-[150px]">{w.disabledAt ? <><span className="badge badge-danger">Disabled</span><span className="mt-1 block max-w-[220px] break-words text-xs text-dim">{fmtDT(w.disabledAt)}{w.disabledReason ? ` · ${w.disabledReason}` : ""}</span></> : <span className="badge badge-ok">Enabled</span>}</td>
                  <td className="min-w-[200px]">
                    {w.disabledAt
                      ? <ActionButton small tone="primary" label="Enable" method="PATCH" url={`/api/admin/widgets/${w.id}`} payload={{ disabled: false }} reason confirm={`Re-enable ${w.publicId}. Pages using it show the tool again.`} successText="Widget enabled" />
                      : <ActionButton small tone="danger" label="Disable" method="PATCH" url={`/api/admin/widgets/${w.id}`} payload={{ disabled: true }} reason confirm={`Pages using ${w.publicId} will show “This widget is not active” with a link to the tool. The owner sees the reason in their dashboard.`} successText="Widget disabled" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={lp.page} size={lp.size} total={list.total} base="/admin/widgets" params={{ q: lp.q || undefined, status: status || undefined, tool: tool || undefined, host: host || undefined, sort: sort || undefined, keys: keyStatus || undefined }} />

      <div className="mt-5" id="keys">
        <Card title="Developer API keys" actions={<span className="flex flex-wrap gap-2 text-xs font-semibold"><Link className="text-blue-2 hover:underline" href="/admin/widgets#keys">All</Link><Link className="text-blue-2 hover:underline" href="/admin/widgets?keys=active#keys">Active</Link><Link className="text-blue-2 hover:underline" href="/admin/widgets?keys=revoked#keys">Revoked</Link></span>}>
          {keys.rows.length === 0 ? <Empty>{keyStatus ? "No API keys match this filter." : "No API keys have been created yet."}</Empty> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Developer API keys</caption>
                <thead><tr><th scope="col">Owner</th><th scope="col">Name</th><th scope="col">Prefix</th><th scope="col">Created</th><th scope="col">Last used</th><th scope="col" className="text-right">Today</th><th scope="col" className="text-right">Total</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                <tbody>
                  {keys.rows.map((k) => (
                    <tr key={k.id}>
                      <td className="min-w-[150px]">{owner(k.owner, k.userId)}</td>
                      <td className="min-w-[130px] break-words">{k.name}</td>
                      <td className="mono whitespace-nowrap text-xs">{k.prefix}…</td>
                      <td className="whitespace-nowrap">{fmtD(k.createdAt)}</td>
                      <td className="whitespace-nowrap">{k.lastUsedAt ? fmtDT(k.lastUsedAt) : <span className="text-dim">Never</span>}</td>
                      <td className="mono text-right">{k.requestsToday.toLocaleString("en-US")}</td>
                      <td className="mono text-right">{k.requestsTotal.toLocaleString("en-US")}</td>
                      <td className="min-w-[150px]">{k.revokedAt ? <><span className="badge badge-danger">Revoked</span><span className="mt-1 block max-w-[220px] break-words text-xs text-dim">{fmtDT(k.revokedAt)}{k.revokedReason ? ` · ${k.revokedReason}` : ""}</span></> : <span className="badge badge-ok">Active</span>}</td>
                      <td className="min-w-[180px]">{k.revokedAt ? <span className="text-xs text-dim">—</span> : <ActionButton small tone="danger" label="Revoke" method="PATCH" url={`/api/admin/api-keys/${k.id}`} reason confirm={`Revoke “${k.name}” (${k.prefix}…). Requests with this key are refused immediately. This cannot be undone; the owner can create a new key.`} successText="Key revoked" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-dim">Showing {keys.rows.length.toLocaleString("en-US")} of {keys.total.toLocaleString("en-US")} keys, most recently used first. Limits per key: {API_V1_LIMIT_PER_MIN} requests per minute and {API_V1_LIMIT_PER_DAY.toLocaleString("en-US")} per UTC day. Only a display prefix and a one-way hash are stored; the key itself cannot be shown. Every disable and revoke needs a reason and is written to the audit log.</p>
        </Card>
      </div>
    </>
  );
}
