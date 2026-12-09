import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { EVALUATE_AFTER_DAYS, MIN_IMPRESSIONS_TO_JUDGE, ROLLBACK_CTR_RATIO, pendingPublish, type Metrics } from "@/lib/seo-overrides";
import built from "@/generated/seo-overrides.json";
import { Card, Empty, Kpi, PageHead, fmtDT } from "@/components/admin/ui";
import { ResultAction } from "@/components/admin/finance/ResultAction";
import { SeoChangeForm } from "@/components/admin/seo/SeoChangeForm";

export const metadata = { title: "SEO changes" };
export const dynamic = "force-dynamic";

const BADGE: Record<string, string> = { PROPOSED: "badge-warn", APPLIED: "badge", LIVE: "badge-ok", ROLLED_BACK: "badge-danger", REJECTED: "badge" };
const LABEL: Record<string, string> = { PROPOSED: "proposed", APPLIED: "waiting for deploy", LIVE: "live", ROLLED_BACK: "rolled back", REJECTED: "rejected" };
const pct = (x: number) => `${(x * 100).toFixed(2)}%`;

function MetricsLine({ m, label }: { m: Metrics | null; label: string }) {
  if (!m) return <span className="text-dim">{label}: no Search Console data</span>;
  return <span>{label} ({m.from} → {m.to}): {m.impressions.toLocaleString("en-US")} impressions · {m.clicks} clicks · CTR {pct(m.ctr)}{m.impressions ? ` · pos ${m.position.toFixed(1)}` : ""}</span>;
}

export default async function SeoChangesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { user } = await adminPage("analytics.read");
  const sp = await searchParams;
  const edit = can(user.role, "content.publish");
  const [rows, pages, autoApply, perWeek] = await Promise.all([
    db.seoOverride.findMany({ orderBy: { createdAt: "desc" }, take: 300 }),
    db.seoUrlStatus.findMany({ where: { inSitemap: true, noindex: false }, select: { path: true, title: true, description: true }, orderBy: { path: "asc" } }),
    getSetting("seo.auto_apply"),
    getSetting("seo.auto_apply_per_week"),
  ]);
  const pending = pendingPublish(rows, built as Record<string, { title: string; description: string }>);
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const shown = sp.status ? rows.filter((r) => r.status === sp.status) : rows;
  const filters = ["PROPOSED", "APPLIED", "LIVE", "ROLLED_BACK", "REJECTED"];

  return (
    <>
      <PageHead
        title="SEO changes"
        lead={`Title and meta-description changes with full history. Every change passes the same quality gate (length, uniqueness, no ban promises or Valve claims), goes live with the next deploy, is confirmed on the live page by the autopilot, then measured with Search Console for ${EVALUATE_AFTER_DAYS} days. If click-through falls by more than ${Math.round((1 - ROLLBACK_CTR_RATIO) * 100)}% (with at least ${MIN_IMPRESSIONS_TO_JUDGE} impressions in both periods) it is rolled back automatically. Results are measured, never promised.`}
        actions={<Link href="/admin/seo/autopilot" className="btn btn-ghost btn-sm">SEO autopilot</Link>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Proposed" value={count("PROPOSED")} href="/admin/seo/changes?status=PROPOSED" sub="Waiting for review" />
        <Kpi label="Waiting for deploy" value={count("APPLIED")} href="/admin/seo/changes?status=APPLIED" sub={`${pending} page(s) differ from the running build`} />
        <Kpi label="Live" value={count("LIVE")} href="/admin/seo/changes?status=LIVE" sub="Confirmed on the live page" />
        <Kpi label="Rolled back" value={count("ROLLED_BACK")} href="/admin/seo/changes?status=ROLLED_BACK" sub="By an admin or automatically" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card title="History" actions={<div className="flex flex-wrap gap-1"><Link href="/admin/seo/changes" className={`btn btn-sm ${!sp.status ? "btn-primary" : "btn-ghost"}`}>All</Link>{filters.map((f) => <Link key={f} href={`/admin/seo/changes?status=${f}`} className={`btn btn-sm ${sp.status === f ? "btn-primary" : "btn-ghost"}`}>{LABEL[f]}</Link>)}</div>}>
          {shown.length === 0 ? <Empty>{rows.length ? "No changes in this view." : "No changes yet. Apply an AI suggestion from the autopilot list or write one here."}</Empty> : (
            <ul className="divide-y divide-line">
              {shown.map((o) => {
                const ev = o.evaluation as ({ verdict: string; reason: string; after: Metrics } | null);
                return (
                  <li key={o.id} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm"><span className={`badge ${BADGE[o.status] ?? "badge"}`}>{LABEL[o.status] ?? o.status}</span><span className="badge">{o.source}</span><a href={o.path} target="_blank" rel="noreferrer" className="mono break-all text-blue-2 underline underline-offset-2">{o.path}</a></p>
                        <dl className="mt-2 grid gap-1 text-sm">
                          <div><dt className="inline text-dim">Before: </dt><dd className="inline text-mute">{o.prevTitle ?? "—"}</dd></div>
                          <div><dt className="inline text-dim">After: </dt><dd className="inline text-silver">{o.title}</dd></div>
                          <div><dt className="inline text-dim">Description: </dt><dd className="inline text-mute">{o.description}</dd></div>
                        </dl>
                        <p className="mt-2 grid gap-0.5 text-xs text-mute">
                          <MetricsLine m={o.baseline as Metrics | null} label="Baseline" />
                          {ev && <MetricsLine m={ev.after} label="After" />}
                          {ev && <span className={ev.verdict === "rollback" ? "text-danger" : "text-silver"}>Verdict: {ev.verdict} — {ev.reason}</span>}
                        </p>
                        <p className="mt-1 text-xs text-dim">Created {fmtDT(o.createdAt)}{o.appliedAt ? ` · applied ${fmtDT(o.appliedAt)}` : ""}{o.liveAt ? ` · live ${fmtDT(o.liveAt)}` : ""}{o.evaluateAfter && !ev ? ` · evaluated after ${fmtDT(o.evaluateAfter)}` : ""}{o.rolledBackAt ? ` · rolled back ${fmtDT(o.rolledBackAt)}` : ""}</p>
                        {o.reason && <p className="mt-1 text-xs text-mute">{o.reason}</p>}
                      </div>
                      {edit && (
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {o.status === "PROPOSED" && <>
                            <ResultAction small tone="primary" label="Apply" url="/api/admin/seo/changes" payload={{ op: "apply", id: o.id }} confirm="Apply this change? It replaces any other live change on this page and goes live with the next deploy." />
                            <ResultAction small label="Reject" url="/api/admin/seo/changes" payload={{ op: "reject", id: o.id }} />
                          </>}
                          {(o.status === "APPLIED" || o.status === "LIVE") && <ResultAction small label="Roll back" url="/api/admin/seo/changes" payload={{ op: "rollback", id: o.id, reason: "Manual rollback from the SEO changes page" }} confirm="Roll back to the page's built-in title and description? Takes effect with the next deploy." />}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="grid content-start gap-4">
          <Card title="Publishing">
            <p className="text-sm text-mute">{pending ? `${pending} page(s) have changes that the running build does not contain yet.` : "The running build matches every applied change."}</p>
            {edit && (env.renderDeployHookUrl
              ? <div className="mt-3"><ResultAction small tone="primary" label="Publish now (start a deploy)" url="/api/admin/seo/changes" payload={{ op: "publish" }} confirm="Start a production deploy now? The site keeps running during the deploy." disabled={!pending} disabledReason={!pending ? "Nothing to publish." : undefined} /></div>
              : <p className="mt-2 text-xs text-dim">No deploy hook is configured, so changes go live with the next code deploy. To publish on demand, set RENDER_DEPLOY_HOOK_URL (Render → service → Settings → Deploy Hook).</p>)}
          </Card>
          <Card title="Automatic changes">
            <p className="text-sm"><span className={`badge ${autoApply ? "badge-ok" : "badge"}`}>{autoApply ? "on" : "off"}</span> <span className="text-mute">{autoApply ? `Up to ${perWeek} vetted AI change(s) per week for low click-through pages; one change per page at a time; a rolled-back page is left alone for 60 days.` : "Suggestions wait for your review. Nothing is changed automatically."}</span></p>
            <Link href="/admin/settings#flags" className="btn btn-ghost btn-sm mt-3">Change in settings</Link>
          </Card>
          {edit && <Card title="Write a change"><SeoChangeForm paths={pages} /></Card>}
        </div>
      </div>
    </>
  );
}
