import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { integrationsSummary, type IntegrationStatus } from "@/lib/integrations";
import { redactSecrets } from "@/lib/admin/ops";
import { breakerOpen } from "@/lib/usage";
import { ActionButton } from "@/components/admin/ActionButton";
import { IntegrationTest } from "@/components/admin/ops/IntegrationTest";
import { Card, Kpi, PageHead, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Integrations" };

const BADGE: Record<IntegrationStatus, string> = { configured: "badge-ok", partial: "badge-warn", invalid: "badge-danger", missing: "", optional: "badge-blue" };
const VAR_BADGE = { configured: "badge-ok", invalid: "badge-danger", missing: "" } as const;

export default async function IntegrationsPage() {
  const auth = await adminPage("system.read");
  const canWrite = can(auth.user.role, "settings.write");
  const list = await integrationsSummary();
  const count = (s: IntegrationStatus) => list.filter((i) => i.status === s).length;
  const failing = list.filter((i) => i.last.failureAt && (!i.last.successAt || i.last.failureAt > i.last.successAt)).length;
  return (
    <>
      <PageHead title="Integrations" lead="Configuration and health of every external service. Values are never shown — only whether each variable is configured. Counters and last outcomes come from our own request wrapper; “Test connection” makes one read-only request server-side." />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Configured" value={count("configured") + count("optional")} href="#list" sub={`of ${list.length} integrations`} />
        <Kpi label="Missing or partial" value={count("missing") + count("partial")} href="#list" sub="Required variables not all set" />
        <Kpi label="Invalid format" value={count("invalid")} href="#list" sub="Set, but rejected by the format check" />
        <Kpi label="Last request failed" value={failing} href="#list" sub="Most recent outcome was a failure" />
      </div>

      <div id="list" className="grid gap-4 scroll-mt-20">
        {list.map((i) => {
          const open = i.providers.some((p) => breakerOpen(p));
          return (
            <Card key={i.id} title={i.name} actions={<span className={`badge ${BADGE[i.status]}`}>{i.status}</span>}>
              <p className="text-sm text-mute">{i.purpose}</p>
              <div className="mt-3 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0">
                  <h3 className="mb-2 text-sm font-semibold">Variables</h3>
                  <ul className="grid gap-1 text-sm">
                    {i.vars.map((v) => (
                      <li key={v.name} className="flex flex-wrap items-center gap-2">
                        <span className={`badge ${VAR_BADGE[v.state]}`}>{v.state}</span>
                        <span className="mono break-all">{v.name}</span>
                        <span className="text-xs text-dim">{v.required ? "required" : "optional"}{v.secret ? " · secret" : ""}{v.note ? ` · ${v.note}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-3 grid gap-2 text-sm">
                    <div><dt className="text-xs uppercase tracking-wider text-dim">Known rate limit</dt><dd>{i.rateLimit}</dd></div>
                    <div><dt className="text-xs uppercase tracking-wider text-dim">Data freshness</dt><dd>{i.freshness}</dd></div>
                  </dl>
                </div>
                <div className="min-w-0">
                  <h3 className="mb-2 text-sm font-semibold">Observed traffic{i.providers.length ? <span className="ml-1 text-xs font-normal text-dim">({i.providers.join(", ")})</span> : null}</h3>
                  {i.providers.length === 0 ? <p className="text-sm text-mute">No outbound server requests are made for this integration, so there is nothing to count.</p> : (
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Last success</dt><dd className="mono">{fmtDT(i.last.successAt)}</dd></div>
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Last failure</dt><dd className="mono">{fmtDT(i.last.failureAt)}</dd></div>
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Last HTTP status</dt><dd className="mono">{i.last.status ?? "—"}</dd></div>
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Circuit (this process)</dt><dd>{open ? <span className="badge badge-danger">open</span> : <span className="badge badge-ok">closed</span>}</dd></div>
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Requests today (UTC)</dt><dd className="mono">{i.usage.today.calls.toLocaleString("en-US")} <span className="text-xs text-dim">/ {i.usage.today.errors} errors</span></dd></div>
                      <div><dt className="text-xs uppercase tracking-wider text-dim">Requests, 14 days</dt><dd className="mono">{i.usage.days14.calls.toLocaleString("en-US")} <span className="text-xs text-dim">/ {i.usage.days14.errors} errors</span></dd></div>
                      {i.last.error && <div className="col-span-2"><dt className="text-xs uppercase tracking-wider text-dim">Last error (redacted)</dt><dd className="mono break-words text-xs">{String(redactSecrets(i.last.error))}</dd></div>}
                    </dl>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-start gap-4 border-t border-line pt-3">
                <div className="min-w-0 flex-1">
                  {i.test.available ? <IntegrationTest id={i.id} name={i.name} /> : <button type="button" className="btn btn-ghost btn-sm" disabled aria-disabled="true" aria-describedby={`t-${i.id}`}>Test connection</button>}
                  <p id={`t-${i.id}`} className="mt-1 text-xs text-dim">{i.test.note}</p>
                  {i.action && <a href={i.action.href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm mt-2">{i.action.label} ↗</a>}
                </div>
                {i.flag && (
                  <div className="min-w-0">
                    <p className="text-sm"><span className="mono">{i.flag.key}</span> <span className={`badge ${i.flag.enabled ? "badge-ok" : "badge-warn"}`}>{i.flag.enabled ? "On" : "Off"}</span></p>
                    <p className="mt-1 max-w-sm text-xs text-dim">{i.flag.note}</p>
                    {canWrite ? (
                      <div className="mt-2"><ActionButton small label={i.flag.enabled ? "Switch off" : "Switch on"} url={`/api/admin/settings/${encodeURIComponent(i.flag.key)}`} method="PUT" payload={{ value: !i.flag.enabled }} reason confirm={`${i.flag.enabled ? "Switch off" : "Switch on"} ${i.flag.key}? Takes effect within about 15 seconds.`} tone={i.flag.enabled ? "danger" : "primary"} successText="Saved" /></div>
                    ) : <p className="mt-1 text-xs text-dim">Only the owner can change flags (<Link className="text-blue-2 underline" href="/admin/settings">Settings</Link>).</p>}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-dim">“Last success / failure” are recorded by the shared provider request wrapper (successes at most every 30 s per provider and process). HTTP 404 counts as a valid answer; 401/403 and other 4xx count as failures, although some (for example a private Steam friend list) are normal answers. Rate limits are the providers’ documented defaults — your plan may differ. Rotation steps are on <Link className="text-blue-2 underline" href="/admin/system">System health</Link>.</p>
    </>
  );
}
