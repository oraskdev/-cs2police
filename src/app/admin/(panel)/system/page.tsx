import Link from "next/link";
import { version as reactVersion } from "react";
import { Prisma } from "@prisma/client";
import pkg from "../../../../../package.json";
import { adminPage, listParams } from "@/lib/admin";
import { db } from "@/lib/db";
import { env, integrationStatus } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { breakerOpen } from "@/lib/usage";
import { RESTORE_RUNBOOK, SECRET_ROTATION, apiUsage, dbPing, dbStatus, fmtAge, fmtBytes, maskSetting, redactSecrets, workerHeartbeat } from "@/lib/admin/ops";
import { Card, Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "System health" };

const KEY_DEPS = ["next", "react", "@prisma/client", "prisma", "zod", "marked", "sanitize-html", "otplib", "tailwindcss", "typescript", "vitest"];

function Dot({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  return <span className={`badge ${ok ? "badge-ok" : warn ? "badge-warn" : "badge-danger"}`}>{children}</span>;
}

export default async function SystemPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("system.read");
  const sp = await searchParams;
  const lp = listParams(sp, 25);
  const kind = typeof sp.kind === "string" && /^[a-z0-9_]{1,30}$/i.test(sp.kind) ? sp.kind : "";
  const where: Prisma.ErrorLogWhereInput = { ...(kind ? { kind } : {}), ...(lp.q ? { OR: [{ message: { contains: lp.q, mode: "insensitive" } }, { path: { contains: lp.q, mode: "insensitive" } }] } : {}), ...(lp.from ? { ts: { gte: lp.from } } : {}) };
  const day = new Date(Date.now() - 86400_000);
  const [ping, hb, dbs, usage, errors, errTotal, kinds, err24, hook, mail, threshold, budget] = await Promise.all([
    dbPing(), workerHeartbeat().catch(() => null), dbStatus(), apiUsage(14),
    db.errorLog.findMany({ where, orderBy: { ts: "desc" }, skip: lp.skip, take: lp.take }),
    db.errorLog.count({ where }),
    db.errorLog.groupBy({ by: ["kind"], _count: { _all: true }, orderBy: { kind: "asc" } }),
    db.errorLog.count({ where: { ts: { gte: day } } }),
    getSetting("alerts.webhook_url"), getSetting("alerts.email"), getSetting("alerts.error_rate_threshold"), getSetting("alerts.monthly_spend_usd"),
  ]);
  const integ = integrationStatus();
  const deps = { ...(pkg.devDependencies as Record<string, string>), ...(pkg.dependencies as Record<string, string>) };
  const up = Math.round(process.uptime());
  const fromS = typeof sp.from === "string" && lp.from ? sp.from : "";
  return (
    <>
      <PageHead title="System health" lead="Live checks from this web process, database status, redacted logs and masked integration status. No secrets are ever shown." actions={<a className="btn btn-ghost btn-sm" href="/api/admin/system/health" target="_blank" rel="noopener">Health JSON</a>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Database ping" value={ping.ok ? `${ping.ms} ms` : null} href="#database" sub={ping.ok ? "SELECT 1 round trip, measured now" : "Database did not answer"} />
        <Kpi label="Worker heartbeat age" value={hb ? fmtAge(hb.ageSec) : null} href="/admin/jobs" sub={hb ? (hb.stale ? "Stale — worker appears down" : "Alive") : "No heartbeat recorded"} />
        <Kpi label="Errors (last 24 h)" value={err24} href="#errors" sub="All kinds" />
        <Kpi label="Process uptime" value={fmtAge(up)} href="#runtime" sub="This web process only" />
      </div>

      <div className="grid gap-4">
        <Card title="Health">
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            <li className="flex flex-wrap items-center gap-2"><Dot ok={ping.ok}>{ping.ok ? "OK" : "Down"}</Dot> Database {ping.ok ? `answered in ${ping.ms} ms` : "is unreachable"}</li>
            <li className="flex flex-wrap items-center gap-2"><Dot ok={!!hb && !hb.stale}>{hb ? (hb.stale ? "Stale" : "OK") : "Missing"}</Dot> Worker heartbeat {hb ? `${fmtAge(hb.ageSec)} ago (${hb.id})` : "never recorded"}</li>
          </ul>
          <h3 className="mb-2 mt-4 text-sm font-semibold">Provider circuit breakers (this process)</h3>
          {usage.providers.length === 0 ? <p className="text-sm text-mute">No provider has been called in the last 14 days, so there is no circuit state to show.</p> : (
            <ul className="flex flex-wrap gap-2">{usage.providers.map((p) => { const open = breakerOpen(p); return <li key={p}><span className={`badge ${open ? "badge-danger" : "badge-ok"}`}>{p}: {open ? "open (short-circuiting for up to 60 s)" : "closed"}</span></li>; })}</ul>
          )}
          <p className="mt-2 text-xs text-dim">Circuit state is kept in memory per process: this shows the web process answering this request, not the standalone worker or other instances.</p>
        </Card>

        <div id="runtime" className="scroll-mt-20">
          <Card title="Deployment & versions">
            <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div><dt className="text-xs uppercase tracking-wider text-dim">Deployed commit</dt><dd className="mono break-all">{env.commit === "dev" ? "dev (no commit id in this environment)" : env.commit}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Environment</dt><dd className="mono">{env.isProd ? "production" : process.env.NODE_ENV ?? "unknown"}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Node.js (running)</dt><dd className="mono">{process.version}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Prisma client (running)</dt><dd className="mono">{Prisma.prismaVersion.client}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">React (running)</dt><dd className="mono">{reactVersion}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">App version</dt><dd className="mono">{pkg.version}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Process uptime</dt><dd className="mono">{fmtAge(up)}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Worker mode</dt><dd className="mono">{env.workerInProcess ? "in-process" : "standalone (npm run worker)"}</dd></div>
            </dl>
            <h3 className="mb-2 mt-4 text-sm font-semibold">Key dependencies (declared in package.json at build time)</h3>
            <div className="table-wrap"><table className="table"><caption className="sr-only">Declared dependency versions</caption><thead><tr><th scope="col">Package</th><th scope="col">Declared range</th></tr></thead><tbody>{KEY_DEPS.filter((d) => deps[d]).map((d) => <tr key={d}><td className="mono">{d}</td><td className="mono">{deps[d]}</td></tr>)}</tbody></table></div>
            <p className="mt-2 text-xs text-dim">Declared ranges come from package.json; the exact installed versions are in the lockfile of the deployed commit.</p>
          </Card>
        </div>

        <div id="database" className="scroll-mt-20">
          <Card title="Database">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs uppercase tracking-wider text-dim">Size</dt><dd className="mono">{dbs.sizeBytes === null ? "Unavailable" : fmtBytes(dbs.sizeBytes)}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Last migration</dt><dd className="mono break-all">{dbs.lastMigration ? dbs.lastMigration.name : "Unavailable"}</dd><dd className="text-xs text-dim">{dbs.lastMigration ? (dbs.lastMigration.finishedAt ? `Applied ${fmtDT(dbs.lastMigration.finishedAt)}` : "Started but not finished — check the deploy log") : ""}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Applied migrations</dt><dd className="mono">{dbs.migrations ?? "Unavailable"}</dd></div>
            </dl>
            <div className="table-wrap mt-3 max-h-96 overflow-y-auto"><table className="table"><caption className="sr-only">Row counts of the main tables</caption><thead><tr><th scope="col">Table</th><th scope="col" className="text-right">Rows (exact count)</th></tr></thead><tbody>{dbs.tables.map((t) => <tr key={t.name}><td className="mono">{t.name}</td><td className="mono text-right">{t.rows === null ? "Unavailable" : t.rows.toLocaleString("en-US")}</td></tr>)}</tbody></table></div>
          </Card>
        </div>

        <Card title="Backups & restore">
          <p className="text-sm"><span className="badge mr-2">Managed by the hosting provider</span>See DEPLOYMENT.md / OPERATIONS.md for the restore runbook. No backup timestamps are shown because this application does not take or observe backups.</p>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-ink p-3 text-xs leading-relaxed text-mute">{RESTORE_RUNBOOK}</pre>
        </Card>

        <div id="api" className="scroll-mt-20">
          <Card title="API spend & quotas (last 14 days, UTC)">
            <dl className="mb-3 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs uppercase tracking-wider text-dim">Spend this month</dt><dd className="font-semibold text-mute">Unavailable — provider billing APIs not connected</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Monthly budget (setting)</dt><dd className="mono">${budget.toLocaleString("en-US")}</dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-dim">Remaining provider quota</dt><dd className="font-semibold text-mute">Unavailable — not reported by providers</dd></div>
            </dl>
            {usage.providers.length === 0 ? <Empty>No provider calls recorded in the last 14 days.</Empty> : (
              <div className="table-wrap"><table className="table"><caption className="sr-only">Provider calls and errors, 14-day totals</caption><thead><tr><th scope="col">Provider</th><th scope="col" className="text-right">Calls</th><th scope="col" className="text-right">Errors</th><th scope="col" className="text-right">Today (UTC)</th></tr></thead><tbody>{usage.totals.map((p) => { const t = usage.rows.find((r) => r.provider === p.provider && r.day === usage.days[0]); return <tr key={p.provider}><td className="mono">{p.provider}</td><td className="mono text-right">{p.calls.toLocaleString("en-US")}</td><td className="mono text-right">{p.errors.toLocaleString("en-US")}</td><td className="mono text-right">{t ? `${t.calls.toLocaleString("en-US")} calls / ${t.errors} errors` : "0 calls"}</td></tr>; })}</tbody></table></div>
            )}
            <p className="mt-2 text-xs text-dim">What is known: the number of outbound calls we made per provider (counted by our own request wrapper). What is not known: what providers billed. Per-day detail is on the <Link className="text-blue-2 underline" href="/admin/tools">Tool registry</Link> page.</p>
          </Card>
        </div>

        <Card title="Alert thresholds & routing" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/settings#alerts">Edit in settings →</Link>}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <div><dt className="text-xs uppercase tracking-wider text-dim">Error-rate threshold</dt><dd className="mono">{threshold} errors / 15 min</dd></div>
            <div><dt className="text-xs uppercase tracking-wider text-dim">Webhook</dt><dd className="mono break-all">{hook ? String(maskSetting("alerts.webhook_url", hook)) : "Not set"}</dd></div>
            <div><dt className="text-xs uppercase tracking-wider text-dim">Email</dt><dd className="mono break-all">{mail ? String(maskSetting("alerts.email", mail)) : "Not set"}{mail && integ.RESEND_API_KEY !== "configured" ? <span className="block text-xs text-warn">Email provider key is missing — email alerts cannot be delivered.</span> : null}</dd></div>
            <div><dt className="text-xs uppercase tracking-wider text-dim">Monthly spend budget</dt><dd className="mono">${budget.toLocaleString("en-US")} <span className="text-xs text-dim">(informational)</span></dd></div>
          </dl>
          <p className="mt-2 text-xs text-dim">Read-only summary. The alerts.check job counts api, provider, payments and job_dead errors every 15 minutes and notifies the routes above when the threshold is reached.{!hook && !mail ? " No route is configured, so alerts are currently not delivered anywhere." : ""}</p>
        </Card>

        <Card title="Integration status (masked)">
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Integration credentials: configured or missing, with rotation instructions</caption>
              <thead><tr><th scope="col">Variable</th><th scope="col">Status</th><th scope="col">How to rotate</th></tr></thead>
              <tbody>{Object.entries(integ).map(([k, v]) => <tr key={k}><td className="mono whitespace-nowrap">{k}</td><td><span className={`badge ${v === "configured" ? "badge-ok" : ""}`}>{v}</span></td><td className="min-w-[280px] text-xs text-mute">{SECRET_ROTATION[k] ?? "Update the env var on the host and redeploy."}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-dim">Only “configured” or “missing” is known to this page — values are never read into it. SESSION_SECRET and ENCRYPTION_KEY are not listed: rotating SESSION_SECRET signs everyone out; ENCRYPTION_KEY must not be rotated without re-encrypting stored evidence and TOTP secrets (see the operations runbook).</p>
        </Card>

        <div id="errors" className="scroll-mt-20">
          <Card title="Error log (redacted)">
            <FilterBar action="/admin/system#errors">
              <F label="Kind" name="kind"><select id="f-kind" name="kind" className="select" defaultValue={kind}><option value="">All</option>{kinds.map((k) => <option key={k.kind} value={k.kind}>{k.kind} ({k._count._all})</option>)}</select></F>
              <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={lp.q} placeholder="Message or path" /></F>
              <F label="Since" name="from"><input id="f-from" name="from" type="date" className="input" defaultValue={fromS} /></F>
            </FilterBar>
            {errors.length === 0 ? <Empty>{kind || lp.q || fromS ? "No log entries match these filters." : "The error log is empty."}</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Error log entries</caption>
                  <thead><tr><th scope="col">When</th><th scope="col">Kind</th><th scope="col">Path</th><th scope="col">Message</th></tr></thead>
                  <tbody>{errors.map((e) => <tr key={String(e.id)}><td className="whitespace-nowrap text-mute">{fmtDT(e.ts)}</td><td><span className="badge">{e.kind}</span></td><td className="mono max-w-[200px] break-all text-xs">{e.path ?? "—"}</td><td className="mono max-w-[480px] break-words text-xs">{String(redactSecrets(e.message))}{e.meta ? <details className="mt-1"><summary className="cursor-pointer text-blue-2">Meta</summary><pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-mute">{JSON.stringify(redactSecrets(e.meta), null, 2)}</pre></details> : null}</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <Pager page={lp.page} size={lp.size} total={errTotal} base="/admin/system" params={{ kind: kind || undefined, q: lp.q || undefined, from: fromS || undefined }} />
            <p className="mt-2 text-xs text-dim">Entries are kept for 60 days. Key/token-like strings and email addresses are redacted before display; no IP addresses are stored in this log.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
