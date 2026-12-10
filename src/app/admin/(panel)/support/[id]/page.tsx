import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { activeEntitlementWhere } from "@/lib/admin/users";
import { REPLY_TEMPLATES, supportStaff, TICKET_STATUSES } from "@/lib/admin/support";
import { Card, Empty, PageHead, fmtD, fmtDT } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ActionButton";
import { AssignSelect, ReplyBox } from "@/components/admin/support/ReplyBox";

export const metadata = { title: "Ticket" };

const STATUS_HELP: Record<string, string> = { OPEN: "Mark as waiting for staff.", PENDING: "Mark as waiting for the user.", CLOSED: "Close this ticket. It can be reopened later." };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { user: me } = await adminPage("support.read");
  const { id } = await params;
  const t = await db.ticket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: "asc" } }, user: true } });
  if (!t) notFound();
  const canReply = can(me.role, "support.reply");
  const canUsers = can(me.role, "users.read");
  const [staff, authors, ctx] = await Promise.all([
    supportStaff(),
    db.user.findMany({ where: { id: { in: [...new Set(t.messages.map((m) => m.authorId).filter((x): x is string => !!x))] } }, select: { id: true, personaName: true } }),
    t.user ? Promise.all([
      db.case.count({ where: { reporterId: t.user.id } }),
      db.ticket.count({ where: { userId: t.user.id } }),
      db.entitlement.count({ where: { userId: t.user.id, ...activeEntitlementWhere() } }),
    ]) : Promise.resolve(null),
  ]);
  const nameOf = (uid: string | null) => (uid ? authors.find((a) => a.id === uid)?.personaName ?? "Staff" : null);
  const u = t.user;

  return (
    <>
      <p className="mb-3 text-sm"><Link href="/admin/support" className="text-blue-2 hover:underline">← Support inbox</Link></p>
      <PageHead title={t.subject} lead={`Ticket ${t.publicId} · ${t.category}${t.receivedEmailId ? " · received by email" : ""} · opened ${fmtDT(t.createdAt)}`} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card title="Conversation" actions={<span className={`badge ${t.status === "OPEN" ? "badge-warn" : t.status === "PENDING" ? "badge-blue" : ""}`}>{t.status}</span>}>
            {t.messages.length === 0 ? <Empty>This ticket has no messages.</Empty> : (
              <ol className="space-y-3">
                {t.messages.map((m) => (
                  <li key={m.id} className={`rounded-xl border p-3 ${m.fromStaff ? "border-line-2 bg-[rgba(66,141,255,.07)]" : "border-line bg-ink"}`}>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-dim">
                      <span className={`badge ${m.fromStaff ? "badge-blue" : ""}`}>{m.fromStaff ? "Staff" : "User"}</span>
                      <span>{m.fromStaff ? nameOf(m.authorId) ?? "Staff" : u?.personaName ?? "Visitor (not signed in)"}</span>
                      <span className="mono">{fmtDT(m.createdAt)}</span>
                      {m.fromStaff && <span className={`badge ${m.emailStatus === "SENT" ? "badge-ok" : m.emailStatus === "FAILED" ? "badge-danger" : "badge-warn"}`}>Email: {m.emailStatus ?? "not recorded"}</span>}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-silver">{m.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Reply">
            {canReply
              ? <ReplyBox ticketId={t.id} templates={REPLY_TEMPLATES} hasEmail={!!t.email} closed={t.status === "CLOSED"} />
              : <ActionButton label="Send reply" url={`/api/admin/support/${t.id}/reply`} disabled disabledReason="Requires the support.reply permission." />}
          </Card>
        </div>

        <aside className="min-w-0 space-y-4" aria-label="Ticket details">
          <Card title="Status & assignment">
            <div className="flex flex-wrap items-start gap-2">
              {TICKET_STATUSES.filter((s) => s !== t.status).map((s) => (
                <ActionButton key={s} label={s === "CLOSED" ? "Close" : s === "OPEN" ? (t.status === "CLOSED" ? "Reopen" : "Mark open") : "Mark pending"} url={`/api/admin/support/${t.id}?to=${s}`} method="PATCH" payload={{ status: s }} small tone={s === "CLOSED" ? "danger" : "ghost"} confirm={STATUS_HELP[s]} disabled={!canReply} disabledReason="Requires the support.reply permission." />
              ))}
            </div>
            <div className="mt-4">
              {canReply ? (
                <>
                  <AssignSelect ticketId={t.id} current={t.assigneeId} staff={staff.map((s) => ({ id: s.id, label: `${s.personaName} (${s.role.replace("_", " ")})${s.id === me.id ? " — me" : ""}` }))} />
                  <div className="mt-2">
                    <ActionButton label="Assign to me" url={`/api/admin/support/${t.id}?to=me`} method="PATCH" payload={{ assigneeId: me.id }} small disabled={t.assigneeId === me.id} disabledReason="Already assigned to you." />
                  </div>
                </>
              ) : <p className="text-sm text-mute">Assignee: {staff.find((s) => s.id === t.assigneeId)?.personaName ?? "Unassigned"}. Changing it requires the support.reply permission.</p>}
            </div>
          </Card>

          <Card title="Account context">
            {!u ? (
              <p className="text-sm text-mute">{t.receivedEmailId ? "Received from the partnership mailbox." : "Sent by a visitor who was not signed in."} {t.email ? "They left an email address for the reply." : "No email address was given, so a reply cannot reach them."}</p>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  {u.avatarUrl ? <img src={u.avatarUrl} alt="" width={40} height={40} className="h-10 w-10 rounded-lg border border-line-2" /> : <span aria-hidden="true" className="h-10 w-10 rounded-lg border border-line-2 bg-ink" />}
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-silver">{u.personaName}</p>
                    <p className="mono break-all text-xs text-dim">{u.steamId}</p>
                  </div>
                </div>
                <p className="mt-3 flex flex-wrap gap-2">
                  <span className={`badge ${u.state === "ACTIVE" ? "badge-ok" : u.state === "SUSPENDED" ? "badge-danger" : ""}`}>{u.state}</span>
                  {u.role !== "USER" && <span className="badge badge-blue">{u.role.replace("_", " ")}</span>}
                  {ctx && ctx[2] > 0 && <span className="badge badge-blue">Premium</span>}
                  {u.restrictReporting && <span className="badge badge-warn">Reporting restricted</span>}
                  {u.restrictCheckout && <span className="badge badge-warn">Checkout restricted</span>}
                  {u.riskFlags.map((f) => <span key={f} className="badge badge-danger">{f}</span>)}
                </p>
                {u.state === "SUSPENDED" && <p className="mt-2 break-words text-sm text-warn">Suspended: {u.suspendedReason ?? "no reason recorded"}</p>}
                <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
                  <dt className="text-dim">Signed up</dt><dd className="mono text-silver">{fmtD(u.createdAt)}</dd>
                  <dt className="text-dim">Last active</dt><dd className="mono text-silver">{fmtD(u.lastActiveAt)}</dd>
                  <dt className="text-dim">Cases</dt><dd className="mono text-silver">{ctx ? ctx[0] : "—"}</dd>
                  <dt className="text-dim">Tickets</dt><dd className="mono text-silver">{ctx ? ctx[1] : "—"}</dd>
                </dl>
                {canUsers
                  ? <Link href={`/admin/users/${u.id}`} className="btn btn-ghost btn-sm mt-3">Open user record</Link>
                  : <p className="hint">Opening the full user record requires the users.read permission.</p>}
              </>
            )}
            <p className="hint">Reply email: {t.email ? "address on file (not displayed)" : "none"}.</p>
          </Card>
        </aside>
      </div>
    </>
  );
}
