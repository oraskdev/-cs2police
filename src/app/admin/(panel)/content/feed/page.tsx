import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { aiAvailable } from "@/lib/ai";
import { getSetting } from "@/lib/settings";
import { Empty, F, FilterBar, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { ContentNav } from "@/components/admin/content/ContentNav";

export const metadata = { title: "News feed" };

const STATES = ["NEW", "DRAFTED", "IGNORED"];
const BADGE: Record<string, string> = { NEW: "badge-blue", DRAFTED: "badge-ok", IGNORED: "" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("content.read");
  const sp = await searchParams;
  const lp = listParams(sp);
  const state = typeof sp.state === "string" && STATES.includes(sp.state) ? sp.state : "";
  const canWrite = can(user.role, "content.write");
  const where: Prisma.SourceItemWhereInput = { ...(state ? { state } : {}), ...(lp.q ? { title: { contains: lp.q, mode: "insensitive" } } : {}) };
  const [rows, total, aiFlag] = await Promise.all([
    db.sourceItem.findMany({ where, orderBy: { fetchedAt: "desc" }, skip: lp.skip, take: lp.take, select: { id: true, feed: true, title: true, url: true, state: true, fetchedAt: true, publishedAt: true, hash: true } }),
    db.sourceItem.count({ where }),
    getSetting("flag.ai_drafts"),
  ]);
  const [drafts, pending] = await Promise.all([
    rows.length ? db.contentItem.findMany({ where: { OR: [{ sourceHash: { in: rows.map((r) => r.hash) } }, { sourceUrl: { in: rows.map((r) => r.url) }, aiGenerated: true }] }, select: { id: true, sourceHash: true, sourceUrl: true, status: true } }) : [],
    rows.length ? db.job.findMany({ where: { idempotencyKey: { in: rows.map((r) => `draft:${r.id}`) } }, select: { id: true, idempotencyKey: true, status: true } }) : [],
  ]);
  const ai = aiAvailable();
  const draftReason = !canWrite ? "Requires content.write" : !ai ? "No AI provider key (ANTHROPIC_API_KEY) is configured" : undefined;
  return (
    <>
      <PageHead title="News feed moderation" lead="Official posts fetched by the news.fetch job. Drafts are generated only from the stored source text and always land in the review queue." />
      <ContentNav current="/admin/content/feed" />
      <p className="mb-3 text-sm text-mute">Automatic AI drafting is <strong className="text-silver">{aiFlag ? "on" : "off"}</strong> (flag.ai_drafts) · AI provider: <strong className="text-silver">{ai ? "configured" : "not configured"}</strong>.</p>
      <FilterBar action="/admin/content/feed">
        <F label="Search" name="q"><input id="f-q" name="q" type="search" className="input" defaultValue={lp.q} placeholder="Title contains…" /></F>
        <F label="State" name="state"><select id="f-state" name="state" className="select" defaultValue={state}><option value="">All</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></F>
      </FilterBar>
      {rows.length === 0 ? <Empty>{state || lp.q ? "No feed items match these filters." : "No feed items yet. They appear after the news.fetch job has run (see Jobs & workers)."}</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Fetched source items</caption>
            <thead><tr><th scope="col">Feed</th><th scope="col">Title</th><th scope="col">State</th><th scope="col">Fetched</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const draft = drafts.find((d) => d.sourceHash === r.hash) ?? drafts.find((d) => d.sourceUrl === r.url);
                const job = pending.find((j) => j.idempotencyKey === `draft:${r.id}`);
                const inFlight = job && (job.status === "QUEUED" || job.status === "RUNNING");
                const safe = /^https:\/\//i.test(r.url);
                return (
                  <tr key={r.id}>
                    <td className="mono whitespace-nowrap">{r.feed}</td>
                    <td className="max-w-[360px]"><span className="break-words font-semibold">{r.title}</span>
                      <span className="block text-xs text-dim">{r.publishedAt ? `Published ${fmtDT(r.publishedAt)} · ` : ""}{safe ? <a className="text-blue-2 underline" href={r.url} target="_blank" rel="noopener noreferrer nofollow">Open source link</a> : "Source link unavailable"}</span></td>
                    <td><span className={`badge ${BADGE[r.state] ?? ""}`}>{r.state}</span>{job && <Link className="mt-1 block text-xs text-blue-2 underline" href={`/admin/jobs/${job.id}`}>Draft job: {job.status}</Link>}</td>
                    <td className="whitespace-nowrap text-mute">{fmtDT(r.fetchedAt)}</td>
                    <td>
                      <span className="flex flex-wrap items-start gap-2">
                        {draft && <Link className="btn btn-ghost btn-sm" href={`/admin/content/${draft.id}`}>Open draft ({draft.status})</Link>}
                        {!draft && r.state !== "DRAFTED" && <ActionButton small label="Create draft now" url={`/api/admin/content/feed/${r.id}`} payload={{ action: "draft" }} disabled={!!draftReason || !!inFlight} disabledReason={draftReason ?? "A draft job is already queued"} successText="Draft job queued" />}
                        {r.state === "NEW" && <ActionButton small label="Ignore" url={`/api/admin/content/feed/${r.id}`} payload={{ action: "ignore" }} disabled={!canWrite} disabledReason="Requires content.write" />}
                        {r.state === "IGNORED" && <ActionButton small label="Restore" url={`/api/admin/content/feed/${r.id}`} payload={{ action: "restore" }} disabled={!canWrite} disabledReason="Requires content.write" />}
                        {r.state === "DRAFTED" && !draft && <span className="text-xs text-dim">Draft was removed</span>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/content/feed" params={{ q: lp.q || undefined, state: state || undefined }} />
    </>
  );
}
