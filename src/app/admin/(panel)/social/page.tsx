import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { integrationStatus } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { SOCIAL_LIMITS, SOCIAL_STATUSES } from "@/lib/admin/content";
import { Empty, F, FilterBar, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { ContentNav } from "@/components/admin/content/ContentNav";
import { SocialEditor } from "@/components/admin/content/SocialEditor";

export const metadata = { title: "Social queue" };

const BADGE: Record<string, string> = { DRAFT: "", APPROVED: "badge-ok", REJECTED: "badge-danger", POSTED: "badge-blue" };
const CHANNELS = ["x", "telegram", "discord"];

export default async function SocialPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await adminPage("content.read");
  const sp = await searchParams;
  const lp = listParams(sp, 20);
  const status = typeof sp.status === "string" && (SOCIAL_STATUSES as readonly string[]).includes(sp.status) ? sp.status : "";
  const channel = typeof sp.channel === "string" && CHANNELS.includes(sp.channel) ? sp.channel : "";
  const canWrite = can(user.role, "content.write"), canApprove = can(user.role, "content.publish");
  const where = { ...(status ? { status } : {}), ...(channel ? { channel } : {}) };
  const [rows, total, counts, discordFlag, telegramFlag] = await Promise.all([
    db.socialDraft.findMany({ where, orderBy: { createdAt: "desc" }, skip: lp.skip, take: lp.take }),
    db.socialDraft.count({ where }),
    db.socialDraft.groupBy({ by: ["status"], _count: { _all: true } }),
    getSetting("flag.discord"), getSetting("flag.telegram"),
  ]);
  const content = await db.contentItem.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.contentId).filter((x): x is string => !!x))] } }, select: { id: true, title: true, status: true } });
  const integ = integrationStatus();
  // No X credential exists in this deployment's configuration at all; Telegram/Discord need their bot token and flag.
  const configured: Record<string, boolean> = { x: false, telegram: integ.TELEGRAM_BOT_TOKEN === "configured" && telegramFlag, discord: integ.DISCORD_BOT_TOKEN === "configured" && discordFlag };
  const n = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const noApprove = "Requires content.publish";
  return (
    <>
      <PageHead title="Social queue" lead="Post drafts created when content is published. A human approves each one; nothing is posted automatically from this system." />
      <ContentNav current="/admin/social" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Drafts to review" value={n("DRAFT")} href="/admin/social?status=DRAFT" />
        <Kpi label="Approved" value={n("APPROVED")} href="/admin/social?status=APPROVED" />
        <Kpi label="Rejected" value={n("REJECTED")} href="/admin/social?status=REJECTED" />
        <Kpi label="Posted" value={n("POSTED")} href="/admin/social?status=POSTED" sub="Automated posting is not implemented" />
      </div>
      <FilterBar action="/admin/social">
        <F label="Status" name="status"><select id="f-status" name="status" className="select" defaultValue={status}><option value="">All</option>{SOCIAL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></F>
        <F label="Channel" name="channel"><select id="f-channel" name="channel" className="select" defaultValue={channel}><option value="">All</option>{CHANNELS.map((s) => <option key={s}>{s}</option>)}</select></F>
      </FilterBar>
      {rows.length === 0 ? <Empty>{status || channel ? "No social drafts match these filters." : "No social drafts yet. They are created when a content item is published."}</Empty> : (
        <ul className="grid gap-3">
          {rows.map((d) => {
            const c = content.find((x) => x.id === d.contentId);
            const api = `/api/admin/social/${d.id}`;
            const postReason = configured[d.channel] ? "Publishing credentials are configured, but automated posting is not implemented — approve the draft and post it manually." : "No approved X/Telegram/Discord publishing credentials configured";
            return (
              <li key={d.id} className="panel grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(220px,300px)]">
                <div className="min-w-0">
                  <p className="mb-2 flex flex-wrap items-center gap-2 text-sm"><span className="badge badge-blue">{d.channel}</span><span className={`badge ${BADGE[d.status] ?? ""}`}>{d.status}</span><span className="text-xs text-dim">Created {fmtDT(d.createdAt)}</span></p>
                  <SocialEditor key={`${d.id}-${d.updatedAt.getTime()}`} id={d.id} initial={d.body} limit={SOCIAL_LIMITS[d.channel] ?? 2000} canEdit={canWrite} locked={d.status === "POSTED" ? "Posted drafts cannot be edited." : undefined} />
                  <p className="mt-2 text-xs text-dim">{c ? <>For: <Link className="text-blue-2 underline" href={`/admin/content/${c.id}`}>{c.title}</Link> ({c.status}){c.status !== "PUBLISHED" && <span className="text-warn"> — the article is no longer published; do not post this.</span>}</> : d.contentId ? "The linked content item no longer exists." : "Not linked to a content item."}</p>
                </div>
                <div className="flex flex-wrap content-start items-start gap-2">
                  {d.status !== "APPROVED" && d.status !== "POSTED" && <ActionButton small tone="primary" label="Approve" url={api} payload={{ action: "approve" }} disabled={!canApprove} disabledReason={noApprove} />}
                  {d.status !== "REJECTED" && d.status !== "POSTED" && <ActionButton small tone="danger" label="Reject" url={api} payload={{ action: "reject" }} disabled={!canApprove} disabledReason={noApprove} />}
                  {(d.status === "REJECTED" || d.status === "APPROVED") && <ActionButton small label="Back to draft" url={api} payload={{ action: "reopen" }} disabled={!canApprove} disabledReason={noApprove} />}
                  <ActionButton small label="Post" url={api} disabled disabledReason={postReason} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={lp.page} size={lp.size} total={total} base="/admin/social" params={{ status: status || undefined, channel: channel || undefined }} />
      <p className="mt-3 text-xs text-dim">Editing an approved draft returns it to DRAFT, so the approved text is always exactly what gets posted. Use “Copy for manual posting” to post an approved draft by hand.</p>
    </>
  );
}
