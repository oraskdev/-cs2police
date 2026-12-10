import { PARTNERSHIP_EMAIL } from "../partnership-address";
import type { Prisma, Ticket } from "@prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { can } from "../rbac";
import { HttpError } from "../session";
import { sendEmail } from "../email";
import type { Actor } from "./users";

export const TICKET_STATUSES = ["OPEN", "PENDING", "CLOSED"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_CATEGORIES = ["general", "account", "appeal", "payment", "refund", "privacy", "security", "press", "partnership", "bug", "feedback"] as const;

/** Fixed reply templates. They only pre-fill the reply box; staff always review and edit before sending. */
export const REPLY_TEMPLATES: { key: string; label: string; body: string }[] = [
  {
    key: "appeal_received",
    label: "Appeal received",
    body: "Hello,\n\nThank you for contacting CS2Police. We have received your appeal and a member of staff will review the restriction on your account. We will reply on this ticket with the outcome. You do not need to send the appeal again.\n\nCS2Police support",
  },
  {
    key: "refund_policy",
    label: "Refund policy pointer",
    body: "Hello,\n\nThank you for your message. Our refund terms are set out in the Refund Policy published on cs2police.com. Please reply with your order reference (it starts with ORD-) so we can look at your specific payment.\n\nCS2Police support",
  },
  {
    key: "delete_account",
    label: "How to delete account",
    body: "Hello,\n\nYou can ask us to delete your account by replying to this ticket from the account you want removed (signed in with Steam), confirming that you want it deleted. Deletion removes your private cases, watchlist, saved configurations and notifications. Records of payments are kept where we are required to keep them for accounting.\n\nCS2Police support",
  },
  {
    key: "how_reporting_works",
    label: "How reporting works",
    body: "Hello,\n\nCS2Police is an independent service and is not affiliated with Valve or Steam. We help you prepare a clear, private case file; we do not submit reports for you and cannot ban anyone. You file the report yourself through the official in-game or Steam reporting options, and only Valve decides the outcome.\n\nCS2Police support",
  },
];

const logAs = (actor: Actor) => ({ actorId: actor.id, actorRole: actor.role, ipHash: actor.ipHash ?? null });

function assertReply(actor: Actor) {
  if (!can(actor.role, "support.reply")) throw new HttpError(403, "You do not have permission for this action.", "forbidden");
}

async function loadTicket(id: string): Promise<Ticket> {
  const t = await db.ticket.findUnique({ where: { id } });
  if (!t) throw new HttpError(404, "Ticket not found.", "not_found");
  return t;
}

export type TicketFilters = { q?: string; status?: string; category?: string; assignee?: string };

export function ticketWhere(f: TicketFilters, viewerId: string): Prisma.TicketWhereInput {
  const and: Prisma.TicketWhereInput[] = [];
  if (f.status && (TICKET_STATUSES as readonly string[]).includes(f.status)) and.push({ status: f.status });
  if (f.category && (TICKET_CATEGORIES as readonly string[]).includes(f.category)) and.push({ category: f.category });
  if (f.assignee === "me") and.push({ assigneeId: viewerId });
  else if (f.assignee === "none") and.push({ assigneeId: null });
  else if (f.assignee) and.push({ assigneeId: f.assignee });
  if (f.q) and.push({ OR: [
    { publicId: { equals: f.q.toUpperCase() } },
    { subject: { contains: f.q, mode: "insensitive" } },
    { user: { is: { OR: [{ steamId: f.q }, { personaName: { contains: f.q, mode: "insensitive" } }] } } },
  ] });
  return and.length ? { AND: and } : {};
}

/**
 * Staff reply. Stored as a TicketMessage (visible to the signed-in user through /api/support). Email delivery is
 * attempted only when the ticket carries an address, and the real outcome is recorded on the message.
 */
export async function replyToTicket(actor: Actor, ticketId: string, body: string) {
  assertReply(actor);
  const text = body.trim().slice(0, 5000);
  if (text.length < 5) throw new HttpError(400, "A reply needs at least 5 characters.", "validation");
  const t = await loadTicket(ticketId);
  let emailStatus: "SENT" | "SKIPPED" | "FAILED" = "SKIPPED"; let emailDetail: string | undefined = "ticket has no email address";
  if (t.email) { const r = await sendEmail(t.email, `Re: [${t.publicId}] ${t.subject}`.slice(0, 200), text, t.category === "partnership" ? PARTNERSHIP_EMAIL : undefined); emailStatus = r.status; emailDetail = r.detail; }
  const before = { status: t.status, assigneeId: t.assigneeId };
  const after = { status: t.status === "CLOSED" ? "CLOSED" : "PENDING", assigneeId: t.assigneeId ?? actor.id };
  const m = await db.$transaction(async (tx) => {
    const msg = await tx.ticketMessage.create({ data: { ticketId, authorId: actor.id, fromStaff: true, body: text, emailStatus } });
    await tx.ticket.update({ where: { id: ticketId }, data: after });
    if (t.userId) await tx.notification.create({ data: { userId: t.userId, type: "support_reply", channel: "inapp", subject: `Support replied to ${t.publicId}`, body: `There is a new reply on your support request “${t.subject.slice(0, 100)}”.`, status: "SENT", sentAt: new Date() } });
    await audit({ ...logAs(actor), action: "ticket.reply", subjectType: "Ticket", subjectId: ticketId, before, after: { ...after, messageId: msg.id, delivery: { stored: true, mail: emailStatus, mailDetail: emailDetail ?? null } } }, tx);
    return msg;
  });
  return { messageId: m.id, emailStatus, emailDetail, status: after.status };
}

export async function updateTicket(actor: Actor, ticketId: string, p: { status?: string; assigneeId?: string | null }) {
  assertReply(actor);
  const t = await loadTicket(ticketId);
  const data: { status?: string; assigneeId?: string | null } = {};
  if (p.status !== undefined) {
    if (!(TICKET_STATUSES as readonly string[]).includes(p.status)) throw new HttpError(400, "Unknown ticket status.", "validation");
    if (p.status !== t.status) data.status = p.status;
  }
  if (p.assigneeId !== undefined) {
    if (p.assigneeId) {
      const s = await db.user.findUnique({ where: { id: p.assigneeId } });
      if (!s || s.state !== "ACTIVE" || !can(s.role, "support.reply")) throw new HttpError(400, "Tickets can only be assigned to active staff who can reply to support.", "validation");
    }
    if ((p.assigneeId || null) !== t.assigneeId) data.assigneeId = p.assigneeId || null;
  }
  if (Object.keys(data).length === 0) throw new HttpError(409, "Nothing to change: the ticket already has that status / assignee.", "already");
  await db.$transaction(async (tx) => {
    await tx.ticket.update({ where: { id: ticketId }, data });
    await audit({ ...logAs(actor), action: data.status ? "ticket.status" : "ticket.assign", subjectType: "Ticket", subjectId: ticketId, before: { status: t.status, assigneeId: t.assigneeId }, after: { status: data.status ?? t.status, assigneeId: data.assigneeId === undefined ? t.assigneeId : data.assigneeId } }, tx);
  });
  return { status: data.status ?? t.status, assigneeId: data.assigneeId === undefined ? t.assigneeId : data.assigneeId };
}

export async function supportStaff() {
  return db.user.findMany({ where: { role: { in: ["SUPPORT", "ADMIN", "OWNER"] }, state: "ACTIVE" }, select: { id: true, personaName: true, role: true }, orderBy: { personaName: "asc" } });
}
