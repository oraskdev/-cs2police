import Link from "next/link";
import { adminPage, listParams } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { listQueue, ratingStats, recentRatings, surveyStats } from "@/lib/feedback";
import { FEEDBACK_STATUSES, RATING_MIN_COUNT, STATUS_LABEL, isPublicStatus, type FeedbackStatus } from "@/lib/feedback-shared";
import { getTool } from "@/tools/registry";
import { ActionButton } from "@/components/admin/ActionButton";
import { Card, Empty, Kpi, PageHead, Pager, fmtDT } from "@/components/admin/ui";

export const metadata = { title: "Community feedback" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const ADMIN_LABEL: Record<FeedbackStatus, string> = { ...STATUS_LABEL, approved: "Approved (open for votes)", declined: "Declined", spam: "Spam" };
const tone = (s: string) => (s === "pending" ? "badge-warn" : isPublicStatus(s) ? "badge-ok" : "");
const MOVES: { status: FeedbackStatus; label: string; tone?: "primary" | "danger" }[] = [
  { status: "approved", label: "Approve", tone: "primary" },
  { status: "planned", label: "Planned" },
  { status: "in_progress", label: "In progress" },
  { status: "shipped", label: "Shipped" },
  { status: "declined", label: "Decline" },
  { status: "spam", label: "Spam", tone: "danger" },
  { status: "pending", label: "Back to review" },
];

export default async function FeedbackAdminPage({ searchParams }: { searchParams: SP }) {
  const { user } = await adminPage("feedback.read");
  const sp = await searchParams;
  const lp = listParams(sp, 20);
  const g = (k: string) => (lp.get(k) ?? "").trim();
  const status = (FEEDBACK_STATUSES as readonly string[]).includes(g("status")) ? g("status") : g("status") === "all" ? undefined : "pending";
  const ratingsTool = /^[a-z0-9-]{1,80}$/.test(g("ratings")) ? g("ratings") : null;
  const [queue, ratings, surveys, toolRatings] = await Promise.all([
    listQueue({ status }, lp).catch(() => null),
    ratingStats().catch(() => null),
    surveyStats().catch(() => null),
    ratingsTool ? recentRatings(ratingsTool).catch(() => null) : null,
  ]);
  const mod = can(user.role, "feedback.moderate");
  const noMod = mod ? undefined : "Requires the feedback.moderate permission.";
  const base = "/admin/feedback";

  return (
    <>
      <PageHead title="Community feedback" lead="Feature suggestions wait here until a moderator approves them; nothing is public before that. Approved items appear on /roadmap without the submitter's name. Bug reports and general feedback arrive in the support inbox (categories “bug” and “feedback”)." actions={<Link href="/admin/support?category=bug" className="btn btn-ghost btn-sm">Bug reports →</Link>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Waiting for review" value={queue ? queue.byStatus.pending : null} href={`${base}?status=pending`} />
        <Kpi label="Open for votes" value={queue ? queue.byStatus.approved : null} href={`${base}?status=approved`} />
        <Kpi label="Planned / in progress" value={queue ? queue.byStatus.planned + queue.byStatus.in_progress : null} href={`${base}?status=planned`} />
        <Kpi label="Shipped" value={queue ? queue.byStatus.shipped : null} href={`${base}?status=shipped`} />
      </div>
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2 text-sm">
        {[...FEEDBACK_STATUSES, "all"].map((s) => (
          <Link key={s} href={`${base}?status=${s}`} className={`btn btn-sm ${(status ?? "all") === s ? "btn-primary" : "btn-ghost"}`} aria-current={(status ?? "all") === s ? "page" : undefined}>
            {s === "all" ? "All" : ADMIN_LABEL[s as FeedbackStatus]}{queue && s !== "all" ? ` (${queue.byStatus[s as FeedbackStatus]})` : ""}
          </Link>
        ))}
      </nav>

      {queue === null ? <Empty>The feedback queue could not be loaded from the database. This is an error, not an empty queue.</Empty> : queue.rows.length === 0 ? (
        <Empty>{status === "pending" ? "No suggestions are waiting for review." : "No suggestions with this status."}</Empty>
      ) : (
        <ul className="grid gap-3">
          {queue.rows.map((i) => {
            const tool = i.toolSlug ? getTool(i.toolSlug) : undefined;
            const api = `/api/admin/feedback/${i.id}`;
            return (
              <li key={i.id} className="panel p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
                  <span className={`badge ${tone(i.status)}`}>{ADMIN_LABEL[i.status as FeedbackStatus] ?? i.status}</span>
                  <span>{i.voteCount} vote{i.voteCount === 1 ? "" : "s"}</span>
                  <span>Received {fmtDT(i.createdAt)}</span>
                  {i.moderatedAt && <span>· last moderated {fmtDT(i.moderatedAt)}</span>}
                  <span>· from {i.user ? <Link className="text-blue-2 hover:underline" href={`/admin/users/${i.user.id}`}>{i.user.personaName}</Link> : "a deleted account"}</span>
                  {tool && <span>· tool: <Link className="text-blue-2 hover:underline" href={`/${tool.slug}`}>{tool.name}</Link></span>}
                </div>
                <h2 className="mt-2 break-words font-semibold text-silver">{i.title}</h2>
                <p className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-line bg-ink p-3 text-sm text-silver">{i.body}</p>
                {i.staffNote && <p className="mt-2 whitespace-pre-wrap break-words text-xs text-mute"><span className="font-semibold">Internal note:</span> {i.staffNote}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {MOVES.filter((m) => m.status !== i.status).map((m) => (
                    <ActionButton key={m.status} small label={m.label} tone={m.tone} url={api} payload={{ status: m.status }} disabled={!mod} disabledReason={noMod}
                      confirm={m.status === "spam" ? "Mark as spam? Three spam strikes pause suggestions from this account." : m.status === "approved" && i.status === "pending" ? "Publish this suggestion on the public roadmap (without the submitter's name)?" : undefined} />
                  ))}
                  <ActionButton small label="Edit wording" url={api} payload={{ status: i.status }} disabled={!mod} disabledReason={noMod}
                    fields={[{ name: "title", label: "Title (leave empty to keep)", placeholder: i.title }, { name: "body", label: "Description (leave empty to keep)", type: "textarea" }, { name: "reason", label: "Why (e.g. removed personal data)", required: true }]} />
                  <ActionButton small label="Internal note" url={api} payload={{ status: i.status }} disabled={!mod} disabledReason={noMod}
                    fields={[{ name: "staffNote", label: "Internal note (never public; empty clears it)", type: "textarea" }]} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {queue && <Pager page={lp.page} size={lp.size} total={queue.total} base={base} params={{ status: status ?? "all", size: g("size") }} />}

      <div className="mt-8 grid gap-4 xl:grid-cols-2">
        <Card title="Tool ratings">
          <p className="mb-3 text-sm text-mute">Real ratings from signed-in users. The public average appears only from {RATING_MIN_COUNT} ratings; no rating structured data is published.</p>
          {ratings === null ? <p className="text-sm text-mute">Unavailable: ratings could not be loaded.</p> : ratings.length === 0 ? <p className="text-sm text-mute">No tool has been rated yet.</p> : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Ratings per tool</caption>
                <thead><tr><th scope="col">Tool</th><th scope="col">Ratings</th><th scope="col">Average</th><th scope="col">Public</th></tr></thead>
                <tbody>
                  {ratings.map((r) => (
                    <tr key={r.toolSlug}>
                      <td><Link className="text-blue-2 hover:underline" href={`${base}?status=${status ?? "all"}&ratings=${r.toolSlug}#ratings`}>{getTool(r.toolSlug)?.name ?? r.toolSlug}</Link></td>
                      <td>{r.count}</td><td>{r.average ?? "—"}</td><td>{r.count >= RATING_MIN_COUNT ? "Shown" : "Hidden (too few)"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Usefulness survey (optional prompt)">
          {surveys === null ? <p className="text-sm text-mute">Unavailable: survey answers could not be loaded.</p> : (
            <ul className="grid gap-2 text-sm">
              {surveys.map((s) => (
                <li key={s.context}><span className="font-semibold text-silver">/{s.context}</span>: {s.count === 0 ? <span className="text-mute">no answers yet</span> : <>{s.count} answer{s.count === 1 ? "" : "s"}, average {s.average} · distribution 1–5: <span className="mono">{s.distribution.join(" / ")}</span></>}</li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {ratingsTool && (
        <div id="ratings" className="mt-4">
          <Card title={`Latest ratings: ${getTool(ratingsTool)?.name ?? ratingsTool}`}>
            {toolRatings === null ? <p className="text-sm text-mute">Unavailable.</p> : toolRatings.length === 0 ? <p className="text-sm text-mute">No ratings for this tool.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Latest ratings for this tool</caption>
                  <thead><tr><th scope="col">User</th><th scope="col">Account created</th><th scope="col">Stars</th><th scope="col">Updated</th><th scope="col">Action</th></tr></thead>
                  <tbody>
                    {toolRatings.map((r) => (
                      <tr key={r.id}>
                        <td><Link className="text-blue-2 hover:underline" href={`/admin/users/${r.user.id}`}>{r.user.personaName}</Link></td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(r.user.createdAt)}</td>
                        <td>{r.stars}</td>
                        <td className="whitespace-nowrap text-mute">{fmtDT(r.updatedAt)}</td>
                        <td><ActionButton small tone="danger" label="Remove" url="/api/admin/feedback/ratings" payload={{ toolSlug: ratingsTool, userId: r.userId }} reason confirm="Remove this rating (for example as part of a rating campaign)?" disabled={!mod} disabledReason={noMod} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
