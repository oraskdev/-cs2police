import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { ALL_TOOLS } from "@/tools/registry";
import { faceitStatus } from "@/lib/faceit";
import { CATEGORY_LABEL, type ToolCategory } from "@/tools/types";
import { TOOL_CACHES, TOOL_REFRESH_JOB, apiUsage, redactSecrets } from "@/lib/admin/ops";
import { Card, Empty, F, FilterBar, Kpi, PageHead, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";

export const metadata = { title: "Tool registry" };

export default async function ToolsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("tools.manage");
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase().slice(0, 60);
  const cat = typeof sp.category === "string" && sp.category in CATEGORY_LABEL ? (sp.category as ToolCategory) : "";
  const status = typeof sp.status === "string" && ["live", "unavailable", "disabled"].includes(sp.status) ? sp.status : "";
  const [overrides, usage, providerErrors] = await Promise.all([
    getSetting("tools.overrides"),
    apiUsage(14),
    db.errorLog.findMany({ where: { kind: "provider" }, orderBy: { ts: "desc" }, take: 20 }),
  ]);
  const fc = await faceitStatus();
  const live = ALL_TOOLS.filter((t) => t.status === "live");
  const disabledN = live.filter((t) => overrides[t.slug]?.disabled).length;
  const tools = ALL_TOOLS.filter((t) => {
    const o = overrides[t.slug];
    if (q && !`${t.slug} ${t.name}`.toLowerCase().includes(q)) return false;
    if (cat && t.category !== cat) return false;
    if (status === "disabled") return !!o?.disabled;
    if (status === "live") return t.status === "live" && !o?.disabled;
    if (status === "unavailable") return t.status !== "live";
    return true;
  });
  return (
    <>
      <PageHead title="Tool registry" lead="Every tool defined in the code registry, with operational overrides. Tool metadata itself changes through a code deployment." />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Live tools" value={live.length - disabledN} href="/admin/tools?status=live" sub="Shipped and enabled — the number we report" />
        <Kpi label="Unavailable" value={ALL_TOOLS.filter((t) => t.status !== "live" && !t.module).length} href="/admin/tools?status=unavailable" sub="Never counted as shipped" />
        <Kpi label="Disabled by override" value={disabledN} href="/admin/tools?status=disabled" sub="Live in code, switched off here" />
        <Kpi label="In registry" value={ALL_TOOLS.length} href="/admin/tools" sub={`Live + unavailable + ${ALL_TOOLS.filter((t) => t.module).length} optional-module tools`} />
      </div>

      <div className="mb-4" id="faceit">
        <Card title="Optional module: FACEIT">
          <p className="text-sm text-mute">Adds two public tools (FACEIT Profile Finder, FACEIT Stats) that read FACEIT’s official Data API. While the module is off, those pages answer 404, are absent from the directory and sitemap, and no request is sent to FACEIT.</p>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-dim">Module</dt><dd>{fc.enabled ? <span className="badge badge-ok">On — tools are public</span> : <span className="badge">Off — tools hidden</span>}</dd></div>
            <div><dt className="text-xs text-dim">API key</dt><dd>{fc.keySource === "environment" ? "Set in the hosting environment (FACEIT_API_KEY)" : fc.keySource === "admin" ? "Saved here (stored encrypted, never displayed)" : "Not configured"}</dd></div>
            <div><dt className="text-xs text-dim">Switch (flag.faceit)</dt><dd>{fc.flagOn ? "On" : "Off"}</dd></div>
          </dl>
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <ActionButton small tone="primary" label={fc.keySource === "admin" ? "Replace API key" : "Add API key"} method="PUT" url="/api/admin/integrations/faceit" reason confirm="Paste the server-side Data API key from the FACEIT developer portal. It is tested against FACEIT first and saved only if FACEIT accepts it." fields={[{ name: "key", label: "FACEIT Data API key", type: "password", required: true }]} successText="Key accepted and saved" />
            <ActionButton small label="Test connection" url="/api/admin/integrations/faceit" disabled={!fc.keySource} disabledReason="Add a key first" successText="FACEIT accepted the key" />
            {fc.flagOn
              ? <ActionButton small tone="danger" label="Switch module off" method="PATCH" url="/api/admin/integrations/faceit" payload={{ enabled: false }} reason confirm="The FACEIT tool pages will answer 404 and leave the directory and sitemap." />
              : <ActionButton small tone="primary" label="Switch module on" method="PATCH" url="/api/admin/integrations/faceit" payload={{ enabled: true }} reason confirm="Publishes /faceit-profile-finder and /faceit-stats and adds them to the directory and sitemap." disabled={!fc.keySource} disabledReason="Needs an API key first" />}
            <ActionButton small tone="danger" label="Remove saved key" method="DELETE" url="/api/admin/integrations/faceit" reason confirm="Deletes the key saved here and switches the module off." disabled={fc.keySource !== "admin"} disabledReason={fc.keySource === "environment" ? "Key comes from the hosting environment" : "No saved key"} />
          </div>
          <p className="mt-2 text-xs text-dim">Owner only, with a fresh authenticator check. Every change is written to the audit log; the key itself is never logged or shown.</p>
        </Card>
      </div>

      <FilterBar action="/admin/tools">
        <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={q} placeholder="Name or slug" /></F>
        <F label="Category" name="category"><select id="f-category" name="category" className="select" defaultValue={cat}><option value="">All</option>{(Object.keys(CATEGORY_LABEL) as ToolCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></F>
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status}><option value="">All</option><option value="live">Live &amp; enabled</option><option value="disabled">Disabled by override</option><option value="unavailable">Unavailable</option></select></F>
      </FilterBar>

      {tools.length === 0 ? <Empty>No tools match these filters.</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Tool registry</caption>
            <thead><tr><th scope="col">Tool</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Updated</th><th scope="col">Tests</th><th scope="col">Data dependencies</th><th scope="col">Override</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {tools.map((t) => {
                const o = overrides[t.slug] ?? {};
                const api = `/api/admin/tools/${t.slug}`;
                const isLive = t.status === "live";
                const cache = TOOL_CACHES[t.slug], job = TOOL_REFRESH_JOB[t.slug];
                return (
                  <tr key={t.slug} id={`tool-${t.slug}`}>
                    <td className="min-w-[180px]"><span className="font-semibold">{t.name}</span>{isLive && !o.disabled ? <Link className="mono block break-all text-xs text-blue-2 hover:underline" href={`/${t.slug}`}>/{t.slug}</Link> : <span className="mono block break-all text-xs text-dim">/{t.slug}</span>}</td>
                    <td className="whitespace-nowrap">{CATEGORY_LABEL[t.category]}</td>
                    <td>{!isLive ? <><span className="badge">Unavailable</span><span className="mt-1 block max-w-[220px] text-xs text-dim">{t.module ? (fc.enabled ? "Optional module is on: this tool is public" : "Optional module (FACEIT) is off") : t.unavailableReason ?? "No reason recorded"}</span></> : o.disabled ? <span className="badge badge-warn">Disabled</span> : <span className="badge badge-ok">Live</span>}</td>
                    <td className="mono whitespace-nowrap">{t.updated}</td>
                    <td className="min-w-[230px]">{t.tests.length ? <ul className="mono space-y-0.5 break-all text-xs text-mute">{t.tests.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="text-xs text-dim">None listed</span>}</td>
                    <td className="min-w-[200px] max-w-[260px] text-xs text-mute">{t.dataDeps.join("; ") || "—"}</td>
                    <td className="max-w-[220px] text-xs">{o.notice ? <p><span className="text-dim">Notice:</span> {o.notice}</p> : null}{o.featuredOrder ? <p><span className="text-dim">Featured order:</span> <span className="mono">{o.featuredOrder}</span></p> : null}{!o.notice && !o.featuredOrder && !o.disabled ? <span className="text-dim">None</span> : null}</td>
                    <td className="min-w-[230px]">
                      <span className="flex flex-wrap items-start gap-2">
                        {o.disabled
                          ? <ActionButton small tone="primary" label="Enable" method="PATCH" url={api} payload={{ disabled: false }} reason confirm={`Re-enable ${t.name} on the public site.`} />
                          : <ActionButton small tone="danger" label="Disable" method="PATCH" url={api} payload={{ disabled: true }} reason confirm={`Visitors to /${t.slug} will see “temporarily disabled” instead of the tool.`} disabled={!isLive} disabledReason="Already unavailable in the registry" />}
                        <ActionButton small label={o.notice ? "Edit notice" : "Set notice"} method="PATCH" url={api} confirm="Maintenance notice shown above the tool (plain text, max 300 characters). Leave empty to remove it." fields={[{ name: "notice", label: "Notice text", type: "textarea", placeholder: o.notice ?? "e.g. Steam is slow right now; results may be delayed." }]} disabled={!isLive} disabledReason="Unavailable tools show their own reason" />
                        <ActionButton small label="Featured order" method="PATCH" url={api} confirm="1 = first. Leave empty (or 0) to remove the tool from the featured order." fields={[{ name: "featuredOrder", label: "Position (1–999)", type: "number", placeholder: o.featuredOrder ? String(o.featuredOrder) : "Not featured" }]} disabled={!isLive} disabledReason="Only live tools can be featured" />
                        <ActionButton small label="Clear cache" url={`${api}/cache`} confirm={cache ? `Deletes: ${cache.label}. ${cache.kinds.some((k) => k === "steam_profile" || k === "vanity") ? "The Steam caches are shared by all Steam lookup tools. " : ""}The next request fetches fresh data from the provider.` : undefined} disabled={!cache} disabledReason="No server-side cache for this tool" successText="Cache cleared" />
                        <ActionButton small label="Refresh data" url={`${api}/refresh`} confirm={job ? `Queues the ${job} job now (at most once per minute).` : undefined} disabled={!job} disabledReason="No background job — data is computed or fetched on demand" successText="Refresh job queued" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-dim">Disable and notice take effect on the tool page immediately (the page is revalidated). Featured order is stored in the override; the public tools directory does not read it yet, so it currently has no visible effect.</p>

      <div className="mt-5 grid gap-4">
        <Card title="API quota & error diagnostics (last 14 days, UTC)" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/system#api">System view →</Link>}>
          {usage.providers.length === 0 ? <Empty>No provider calls recorded in the last 14 days.</Empty> : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Provider calls and errors, 14-day totals</caption>
                  <thead><tr><th scope="col">Provider</th><th scope="col" className="text-right">Calls</th><th scope="col" className="text-right">Errors</th><th scope="col" className="text-right">Error rate</th></tr></thead>
                  <tbody>{usage.totals.map((p) => <tr key={p.provider}><td className="mono">{p.provider}</td><td className="mono text-right">{p.calls.toLocaleString("en-US")}</td><td className="mono text-right">{p.errors.toLocaleString("en-US")}</td><td className="mono text-right">{p.calls ? `${((p.errors / p.calls) * 100).toFixed(1)}%` : "—"}</td></tr>)}</tbody>
                </table>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-blue-2">Per provider per day</summary>
                <div className="table-wrap mt-2 max-h-96 overflow-y-auto">
                  <table className="table">
                    <caption className="sr-only">Provider calls per day</caption>
                    <thead><tr><th scope="col">Day</th><th scope="col">Provider</th><th scope="col" className="text-right">Calls</th><th scope="col" className="text-right">Errors</th></tr></thead>
                    <tbody>{usage.rows.map((r) => <tr key={`${r.day}-${r.provider}`}><td className="mono">{r.day}</td><td className="mono">{r.provider}</td><td className="mono text-right">{r.calls.toLocaleString("en-US")}</td><td className="mono text-right">{r.errors.toLocaleString("en-US")}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
            </>
          )}
          <p className="mt-2 text-xs text-dim">Counted by our own outbound request wrapper (each retry counts as a call). Remaining provider quota is not known — providers do not report it to us.</p>
        </Card>
        <Card title="Recent provider errors" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/system?kind=provider#errors">All provider errors →</Link>}>
          {providerErrors.length === 0 ? <Empty>No provider errors in the error log.</Empty> : (
            <div className="table-wrap"><table className="table"><caption className="sr-only">Recent provider errors</caption><thead><tr><th scope="col">When</th><th scope="col">Message (redacted)</th></tr></thead><tbody>{providerErrors.map((e) => <tr key={String(e.id)}><td className="whitespace-nowrap text-mute">{fmtDT(e.ts)}</td><td className="mono break-words text-xs">{String(redactSecrets(e.message))}</td></tr>)}</tbody></table></div>
          )}
        </Card>
      </div>
    </>
  );
}
