import type { Prisma, Role, User, UserState } from "@prisma/client";
import { grantDays, passes } from "../predictions/plan";
import { lockAccount, nextStart } from "../predictions/access";
import { db } from "../db";
import { audit } from "../audit";
import { can, ROLE_RANK, type Permission } from "../rbac";
import { HttpError, clientIp, type Auth } from "../session";
import { ipHash } from "../crypto";
import { sendEmail } from "../email";
import { grantEntitlement, revokeEntitlement } from "../payments/orders";
import { csvResponse, json } from "../http";
import { eraseFeedback, exportFeedback } from "../feedback";
import { eraseLibrary, exportLibrary } from "@/lib/config-library/server";
import { eraseShares, exportShares } from "@/lib/cards/server";
import { eraseCommunity, exportCommunity } from "../community/moderation";

/**
 * Business rules for the admin Users / Staff modules.
 * Every function takes the acting staff member, re-checks the permission and the object-level
 * rules (rank, self, last OWNER) and writes its own audit record, so route handlers stay thin
 * and the rules are testable without HTTP.
 */

export type Actor = { id: string; role: Role; ipHash?: string | null; sessionId?: string };

export async function actorFromAuth(auth: Auth): Promise<Actor> {
  return { id: auth.user.id, role: auth.user.role, ipHash: ipHash(await clientIp()), sessionId: auth.session.id };
}

export const ROLES: Role[] = ["USER", "ANALYST", "CONTENT_EDITOR", "SUPPORT", "ADMIN", "OWNER"];
export const USER_STATES: UserState[] = ["ACTIVE", "SUSPENDED", "DELETED"];
export const LIVE_WINDOW_MS = 5 * 60_000;
export const EXPORT_ROW_CAP = 5000;
const ID_FILTER_CAP = 10_000;
const DAY = 86400_000;

function assertCan(actor: Actor, perm: Permission) {
  if (!can(actor.role, perm)) throw new HttpError(403, "You do not have permission for this action.", "forbidden");
}

function reasonOf(reason: string | undefined | null): string {
  const r = (reason ?? "").trim();
  if (r.length < 5) throw new HttpError(400, "A reason of at least 5 characters is required for this action.", "reason_required");
  return r.slice(0, 500);
}

const logAs = (actor: Actor) => ({ actorId: actor.id, actorRole: actor.role, ipHash: actor.ipHash ?? null });

async function load(id: string): Promise<User> {
  const u = await db.user.findUnique({ where: { id } });
  if (!u) throw new HttpError(404, "User not found.", "not_found");
  return u;
}

type Target = Pick<User, "id" | "role" | "state"> & { isSuperAdmin?: boolean };

/**
 * Object-level rule shared by every mutation and by the bulk preview.
 * Returns a human-readable reason why `actor` may not act on `target`, or null when allowed.
 */
export function actBlock(actor: Actor, target: Target, opts: { allowSelf?: boolean; allowDeleted?: boolean } = {}): string | null {
  if (target.state === "DELETED" && !opts.allowDeleted) return "account is deleted";
  // The super-administrator can only ever be changed by itself (and never suspended, demoted or deleted at all).
  if (target.isSuperAdmin && target.id !== actor.id) return "the super-administrator account is protected";
  if (target.id === actor.id) return opts.allowSelf ? null : "this is your own account";
  if (actor.role !== "OWNER" && ROLE_RANK[target.role] >= ROLE_RANK[actor.role]) return "equal or higher role than yours";
  return null;
}

function assertActOn(actor: Actor, target: Target, opts?: { allowSelf?: boolean; allowDeleted?: boolean }) {
  const why = actBlock(actor, target, opts);
  if (why) throw new HttpError(why === "account is deleted" ? 409 : 403, `Not allowed: ${why}.`, why === "account is deleted" ? "deleted" : "forbidden_target");
}

/** Locks the OWNER rows and refuses when `target` is the only active OWNER left. Call inside a transaction. */
async function assertNotLastOwner(tx: Prisma.TransactionClient, target: Target) {
  if (target.role !== "OWNER") return;
  await tx.$queryRaw`SELECT id FROM "User" WHERE role = 'OWNER' FOR UPDATE`;
  const others = await tx.user.count({ where: { role: "OWNER", state: "ACTIVE", id: { not: target.id } } });
  if (others === 0) throw new HttpError(409, "The last OWNER can never be demoted, suspended or deleted.", "last_owner");
}

// ——————————————————————————— Listing & filters ———————————————————————————

export type UserFilters = {
  q?: string; from?: Date; to?: Date; activeFrom?: Date; activeTo?: Date; role?: Role; state?: UserState; locale?: string; country?: string;
  premium?: "yes" | "no"; minSpendCents?: number; minCases?: number; flag?: string; channel?: string; live?: boolean;
  newDays?: number; activeDays?: number; inactiveDays?: number; returning?: boolean;
};

export const USER_FILTER_KEYS = ["q", "from", "to", "activeFrom", "activeTo", "role", "state", "locale", "country", "premium", "minSpend", "minCases", "flag", "channel", "live", "new", "activeDays", "inactiveDays", "returning", "sort"] as const;

const dateStart = (v?: string) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v) : undefined);
const dateEnd = (v?: string) => {
  const d = dateStart(v);
  return d && /^\d{4}-\d{2}-\d{2}$/.test(v!) ? new Date(d.getTime() + DAY - 1) : d;
};
const posInt = (v: string | undefined, max: number) => { const n = Math.floor(Number(v)); return v && Number.isFinite(n) && n > 0 ? Math.min(n, max) : undefined; };

/** Parses the URL filters. `allowSpend` must be false for viewers without finance.read (the filter is then ignored). */
export function parseUserFilters(get: (k: string) => string | undefined, allowSpend: boolean): UserFilters {
  const s = (k: string, max = 60) => { const v = (get(k) ?? "").trim().slice(0, max); return v || undefined; };
  const role = s("role"); const state = s("state"); const premium = s("premium"); const spend = Number(get("minSpend"));
  return {
    q: s("q", 100),
    from: dateStart(get("from")), to: dateEnd(get("to")), activeFrom: dateStart(get("activeFrom")), activeTo: dateEnd(get("activeTo")),
    role: ROLES.includes(role as Role) ? (role as Role) : undefined,
    state: USER_STATES.includes(state as UserState) ? (state as UserState) : undefined,
    locale: s("locale", 10)?.toLowerCase(),
    country: s("country", 2)?.toUpperCase(),
    premium: premium === "yes" || premium === "no" ? premium : undefined,
    minSpendCents: allowSpend && Number.isFinite(spend) && spend > 0 ? Math.round(spend * 100) : undefined,
    minCases: posInt(get("minCases"), 100_000),
    flag: s("flag", 40),
    channel: s("channel"),
    live: get("live") === "1",
    newDays: posInt(get("new"), 3650), activeDays: posInt(get("activeDays"), 3650), inactiveDays: posInt(get("inactiveDays"), 3650),
    returning: get("returning") === "1",
  };
}

export const activeEntitlementWhere = (now = new Date()): Prisma.EntitlementWhereInput => ({ revokedAt: null, startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });
export const liveSessionWhere = (now = new Date()): Prisma.SessionWhereInput => ({ revokedAt: null, expiresAt: { gt: now }, lastSeenAt: { gte: new Date(now.getTime() - LIVE_WINDOW_MS) } });

/** `capped` is true when an aggregate filter (spend / case count) matched more accounts than can be listed at once. */
export async function userWhere(f: UserFilters): Promise<{ where: Prisma.UserWhereInput; capped: boolean }> {
  const now = new Date();
  const and: Prisma.UserWhereInput[] = [];
  let capped = false;
  if (f.q) {
    const q = f.q;
    and.push({ OR: [
      { id: q },
      { steamId: /^\d{5,20}$/.test(q) ? { contains: q } : q },
      { personaName: { contains: q, mode: "insensitive" } },
      // Email matches only on a verified address, and only as an exact match.
      { AND: [{ email: { equals: q, mode: "insensitive" } }, { emailVerifiedAt: { not: null } }] },
    ] });
  }
  if (f.from || f.to) and.push({ createdAt: { gte: f.from, lte: f.to } });
  if (f.activeFrom || f.activeTo) and.push({ lastActiveAt: { gte: f.activeFrom, lte: f.activeTo } });
  if (f.role) and.push({ role: f.role });
  if (f.state) and.push({ state: f.state });
  if (f.locale) and.push({ locale: f.locale });
  if (f.country) and.push({ country: f.country });
  if (f.channel) and.push({ acquisitionChannel: f.channel });
  if (f.flag) and.push(f.flag === "any" ? { NOT: { riskFlags: { isEmpty: true } } } : { riskFlags: { has: f.flag } });
  if (f.premium === "yes") and.push({ entitlements: { some: activeEntitlementWhere(now) } });
  if (f.premium === "no") and.push({ entitlements: { none: activeEntitlementWhere(now) } });
  if (f.live) and.push({ sessions: { some: liveSessionWhere(now) } });
  if (f.newDays) and.push({ createdAt: { gte: new Date(now.getTime() - f.newDays * DAY) } });
  if (f.activeDays) and.push({ lastActiveAt: { gte: new Date(now.getTime() - f.activeDays * DAY) } });
  if (f.inactiveDays) and.push({ state: "ACTIVE", OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(now.getTime() - f.inactiveDays * DAY) } }] });
  if (f.returning) {
    // Same definition as the "Returning users" metric: last activity at least one day after sign-up.
    const g = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE "lastActiveAt" IS NOT NULL AND "lastActiveAt" >= "createdAt" + interval '1 day' ORDER BY id LIMIT ${ID_FILTER_CAP + 1}`;
    if (g.length > ID_FILTER_CAP) capped = true;
    and.push({ id: { in: g.slice(0, ID_FILTER_CAP).map((x) => x.id) } });
  }
  if (f.minCases) {
    const g = await db.case.groupBy({ by: ["reporterId"], having: { reporterId: { _count: { gte: f.minCases } } }, orderBy: { reporterId: "asc" }, take: ID_FILTER_CAP + 1 });
    if (g.length > ID_FILTER_CAP) capped = true;
    and.push({ id: { in: g.slice(0, ID_FILTER_CAP).map((x) => x.reporterId) } });
  }
  if (f.minSpendCents) {
    const g = await db.order.groupBy({ by: ["userId"], where: { status: "CONFIRMED" }, having: { priceUsdCents: { _sum: { gte: f.minSpendCents } } }, orderBy: { userId: "asc" }, take: ID_FILTER_CAP + 1 });
    if (g.length > ID_FILTER_CAP) capped = true;
    and.push({ id: { in: g.slice(0, ID_FILTER_CAP).map((x) => x.userId) } });
  }
  return { where: and.length ? { AND: and } : {}, capped };
}

export type UserRow = {
  id: string; steamId: string; personaName: string; avatarUrl: string | null; role: Role; state: UserState;
  createdAt: string; lastActiveAt: string | null; locale: string; country: string | null; acquisitionChannel: string | null;
  cases: number; spendCents: number; premium: boolean; riskFlags: string[]; restrictReporting: boolean; restrictCheckout: boolean;
  /** Present only when verified. Never shown in the table; used by the permissioned CSV export. */
  verifiedEmail: string | null;
};

export async function listUsers(f: UserFilters, page: { skip: number; take: number }, sort?: string): Promise<{ rows: UserRow[]; total: number; capped: boolean }> {
  const { where, capped } = await userWhere(f);
  const orderBy: Prisma.UserOrderByWithRelationInput[] = sort === "active" ? [{ lastActiveAt: { sort: "desc", nulls: "last" } }, { id: "asc" }] : sort === "oldest" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }];
  const [users, total] = await Promise.all([
    db.user.findMany({ where, orderBy, skip: page.skip, take: page.take, include: { _count: { select: { cases: true } } } }),
    db.user.count({ where }),
  ]);
  const ids = users.map((u) => u.id);
  const [spend, prem] = ids.length ? await Promise.all([
    db.order.groupBy({ by: ["userId"], where: { userId: { in: ids }, status: "CONFIRMED" }, _sum: { priceUsdCents: true } }),
    db.entitlement.findMany({ where: { userId: { in: ids }, ...activeEntitlementWhere() }, select: { userId: true }, distinct: ["userId"] }),
  ]) : [[], []];
  const spendBy = new Map(spend.map((s) => [s.userId, s._sum.priceUsdCents ?? 0]));
  const premSet = new Set(prem.map((p) => p.userId));
  return {
    total, capped,
    rows: users.map((u) => ({
      id: u.id, steamId: u.steamId, personaName: u.personaName, avatarUrl: u.avatarUrl, role: u.role, state: u.state,
      createdAt: u.createdAt.toISOString(), lastActiveAt: u.lastActiveAt?.toISOString() ?? null, locale: u.locale, country: u.country, acquisitionChannel: u.acquisitionChannel,
      cases: u._count.cases, spendCents: spendBy.get(u.id) ?? 0, premium: premSet.has(u.id), riskFlags: u.riskFlags, restrictReporting: u.restrictReporting, restrictCheckout: u.restrictCheckout,
      verifiedEmail: u.email && u.emailVerifiedAt ? u.email : null,
    })),
  };
}

export async function userKpis() {
  const now = new Date();
  const [total, new7, active30, live, suspended, premium] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: new Date(now.getTime() - 7 * DAY) } } }),
    db.user.count({ where: { lastActiveAt: { gte: new Date(now.getTime() - 30 * DAY) } } }),
    db.user.count({ where: { sessions: { some: liveSessionWhere(now) } } }),
    db.user.count({ where: { state: "SUSPENDED" } }),
    db.user.count({ where: { entitlements: { some: activeEntitlementWhere(now) } } }),
  ]);
  return { total, new7, active30, live, suspended, premium };
}

// ——————————————————————————— Moderation ———————————————————————————

export async function suspendUser(actor: Actor, id: string, reason: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u);
  if (u.state === "SUSPENDED") throw new HttpError(409, "This account is already suspended.", "already");
  return db.$transaction(async (tx) => {
    await assertNotLastOwner(tx, u);
    await tx.user.update({ where: { id }, data: { state: "SUSPENDED", suspendedReason: why } });
    const s = await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "suspended" } });
    await audit({ ...logAs(actor), action: "user.suspend", subjectType: "User", subjectId: id, before: { state: u.state }, after: { state: "SUSPENDED", sessionsRevoked: s.count }, reason: why }, tx);
    return { state: "SUSPENDED" as const, sessionsRevoked: s.count };
  });
}

export async function unsuspendUser(actor: Actor, id: string, reason: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u);
  if (u.state !== "SUSPENDED") throw new HttpError(409, "This account is not suspended.", "already");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { state: "ACTIVE", suspendedReason: null } });
    await audit({ ...logAs(actor), action: "user.unsuspend", subjectType: "User", subjectId: id, before: { state: "SUSPENDED", suspendedReason: u.suspendedReason }, after: { state: "ACTIVE" }, reason: why }, tx);
  });
  return { state: "ACTIVE" as const };
}

export type RestrictionKind = "reporting" | "checkout";

export async function setRestriction(actor: Actor, id: string, kind: RestrictionKind, value: boolean, reason: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u);
  const field = kind === "reporting" ? "restrictReporting" : "restrictCheckout";
  if (u[field] === value) throw new HttpError(409, value ? `${kind === "reporting" ? "Reporting" : "Checkout"} is already restricted for this account.` : "That restriction is not active.", "already");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { [field]: value } });
    await audit({ ...logAs(actor), action: `user.${value ? "restrict" : "unrestrict"}_${kind}`, subjectType: "User", subjectId: id, before: { [field]: u[field] }, after: { [field]: value }, reason: why }, tx);
  });
  return { [field]: value };
}

/** Revokes one session or all of them. Staff may revoke their own other sessions; the session in use is kept. */
export async function revokeSessions(actor: Actor, id: string, reason: string, sessionId?: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u, { allowSelf: true });
  if (sessionId) {
    const s = await db.session.findFirst({ where: { id: sessionId, userId: id } });
    if (!s) throw new HttpError(404, "Session not found for this user.", "not_found");
    if (s.revokedAt) throw new HttpError(409, "That session is already revoked.", "already");
    if (sessionId === actor.sessionId) throw new HttpError(409, "That is the session you are using right now. Sign out instead.", "current_session");
  }
  const r = await db.session.updateMany({
    where: { userId: id, revokedAt: null, ...(sessionId ? { id: sessionId } : actor.id === id && actor.sessionId ? { id: { not: actor.sessionId } } : {}) },
    data: { revokedAt: new Date(), revokedReason: "revoked by staff" },
  });
  await audit({ ...logAs(actor), action: "user.sessions_revoke", subjectType: "User", subjectId: id, before: { scope: sessionId ? "one" : "all" }, after: { sessionsRevoked: r.count, sessionId: sessionId ?? null }, reason: why });
  return { sessionsRevoked: r.count };
}

export async function assignRole(actor: Actor, id: string, role: Role, reason: string) {
  assertCan(actor, "roles.assign");
  const why = reasonOf(reason);
  if (!ROLES.includes(role)) throw new HttpError(400, "Unknown role.", "validation");
  // There is exactly one way to become owner: the OWNER_STEAM_ID bootstrap at sign-in. It is never assignable.
  if (role === "OWNER") throw new HttpError(403, "The owner role cannot be assigned. It is set only through the OWNER_STEAM_ID configuration.", "owner_not_assignable");
  const u = await load(id);
  if (u.steamId.startsWith("email:")) throw new HttpError(403,"Email prediction accounts cannot be staff.");
  if (u.id === actor.id) throw new HttpError(403, "You cannot change your own role.", "self");
  assertActOn(actor, u);
  if (u.role === role) throw new HttpError(409, `This account already has the role ${role}.`, "already");
  if (role !== "USER" && u.state !== "ACTIVE") throw new HttpError(409, "Only active accounts can hold a staff role.", "not_active");
  return db.$transaction(async (tx) => {
    await assertNotLastOwner(tx, u);
    await tx.user.update({ where: { id }, data: { role } });
    // A privilege change always ends existing sessions: the next sign-in gets the right lifetime and a fresh 2FA check.
    const s = await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "role changed" } });
    await audit({ ...logAs(actor), action: "user.role_assign", subjectType: "User", subjectId: id, before: { role: u.role }, after: { role, sessionsRevoked: s.count }, reason: why }, tx);
    return { role, sessionsRevoked: s.count };
  });
}

export async function grantPredictions(actor:Actor,id:string,plan:keyof typeof passes,days:number,reason:string) {
  assertCan(actor,"users.entitle");
  const why=reasonOf(reason);
  if (!grantDays.some(d=>d===days) || !Object.hasOwn(passes,plan)) throw new HttpError(400,"Invalid plan or duration");
  return db.$transaction(async tx=>{
    await lockAccount(tx,id);
    const target=await tx.user.findUnique({where:{id}});
    if(!target || target.state!=="ACTIVE") throw new HttpError(409,"Select an active member");
    assertActOn(actor,target,{allowSelf:true});
    const startsAt=await nextStart(tx,id,new Date());
    const expiresAt=new Date(+startsAt+days*DAY);
    const e=await tx.entitlement.create({data:{userId:id,product:passes[plan],source:"ADMIN_GRANT",
      grantedById:actor.id,reason:why,startsAt,expiresAt}});
    const after={entitlementId:e.id,plan,days,startsAt:startsAt.toISOString(),expiresAt:expiresAt.toISOString()};
    await audit({...logAs(actor),action:"entitlement.grant",subjectType:"User",subjectId:id,after,reason:why},tx);
    return after;
  });
}

export async function grantPremium(actor: Actor, id: string, reason: string, casePublicId?: string | null) {
  assertCan(actor, "users.entitle");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u, { allowSelf: true });
  let caseId: string | null = null;
  if (casePublicId) {
    const c = await db.case.findFirst({ where: { publicId: casePublicId, reporterId: id, removedAt: null } });
    if (!c) throw new HttpError(404, "That case does not belong to this user (or was removed).", "not_found");
    if (c.enhanced) throw new HttpError(409, "That case already has an Enhanced Report.", "already");
    caseId = c.id;
  }
  const e = await grantEntitlement({ userId: id, caseId, grantedById: actor.id, grantedByRole: actor.role, reason: why });
  return { entitlementId: e.id, expiresAt: e.expiresAt };
}

export async function revokePremium(actor: Actor, id: string, entitlementId: string, reason: string) {
  assertCan(actor, "users.entitle");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u, { allowSelf: true, allowDeleted: true });
  const e = await db.entitlement.findFirst({ where: { id: entitlementId, userId: id } });
  if (!e) throw new HttpError(404, "Entitlement not found for this user.", "not_found");
  if (e.revokedAt) throw new HttpError(409, "That entitlement is already revoked.", "already");
  const r = await revokeEntitlement({ entitlementId, revokedById: actor.id, revokedByRole: actor.role, reason: why });
  return { entitlementId: r.id, revokedAt: r.revokedAt };
}

export type NoticeResult = { notificationId: string; inApp: "SENT"; email: "SENT" | "SKIPPED" | "FAILED"; emailDetail?: string };

/**
 * Transactional notice. The in-app notification is always created. Email is attempted only on request, only to a
 * verified address, and only through sendEmail() (which sends nothing unless email is configured and enabled).
 */
export async function sendNotice(actor: Actor, id: string, p: { subject: string; body: string; email?: boolean }, reason: string): Promise<NoticeResult> {
  assertCan(actor, "users.notify");
  const why = reasonOf(reason);
  const subject = p.subject.trim().slice(0, 150); const text = p.body.trim().slice(0, 4000);
  if (subject.length < 3 || text.length < 5) throw new HttpError(400, "A subject (3+ characters) and a message (5+ characters) are required.", "validation");
  const u = await load(id);
  assertActOn(actor, u);
  const n = await db.notification.create({ data: { userId: id, type: "admin_notice", channel: "inapp", subject, body: text, status: "SENT", sentAt: new Date() } });
  let email: NoticeResult["email"] = "SKIPPED"; let emailDetail: string | undefined = "email copy not requested";
  if (p.email) {
    if (!u.email || !u.emailVerifiedAt) emailDetail = "user has no verified email address";
    else { const r = await sendEmail(u.email, subject, text); email = r.status; emailDetail = r.detail; }
  }
  // Keys avoid the word "email" so the audit redactor keeps the delivery outcome readable.
  await audit({ ...logAs(actor), action: "user.notice", subjectType: "User", subjectId: id, after: { notificationId: n.id, subject, delivery: { inApp: "SENT", mail: email, mailDetail: emailDetail ?? null } }, reason: why });
  return { notificationId: n.id, inApp: "SENT", email, emailDetail };
}

export async function addNote(actor: Actor, id: string, body: string) {
  assertCan(actor, "users.moderate");
  const text = body.trim().slice(0, 4000);
  if (text.length < 3) throw new HttpError(400, "A note needs at least 3 characters.", "validation");
  const u = await load(id);
  assertActOn(actor, u, { allowDeleted: true, allowSelf: false });
  const n = await db.userNote.create({ data: { userId: id, authorId: actor.id, body: text } });
  await audit({ ...logAs(actor), action: "user.note_add", subjectType: "User", subjectId: id, after: { noteId: n.id, length: text.length } });
  return { noteId: n.id };
}

const FLAG_RE = /^[a-z0-9][a-z0-9_.:-]{1,39}$/;

export async function addRiskFlag(actor: Actor, id: string, flag: string, reason: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const f = flag.trim().toLowerCase();
  if (!FLAG_RE.test(f) || f === "any") throw new HttpError(400, "Flags are 2–40 characters: lowercase letters, digits and _ . : -", "validation");
  const u = await load(id);
  assertActOn(actor, u);
  if (u.riskFlags.includes(f)) throw new HttpError(409, "That flag is already set.", "already");
  const next = [...u.riskFlags, f];
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { riskFlags: next } });
    await audit({ ...logAs(actor), action: "user.flag_add", subjectType: "User", subjectId: id, before: { riskFlags: u.riskFlags }, after: { riskFlags: next }, reason: why }, tx);
  });
  return { riskFlags: next };
}

export async function resolveRiskFlag(actor: Actor, id: string, flag: string, reason: string) {
  assertCan(actor, "users.moderate");
  const why = reasonOf(reason);
  const u = await load(id);
  assertActOn(actor, u, { allowDeleted: true });
  if (!u.riskFlags.includes(flag)) throw new HttpError(404, "That flag is not set on this account.", "not_found");
  const next = u.riskFlags.filter((x) => x !== flag);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { riskFlags: next } });
    await audit({ ...logAs(actor), action: "user.flag_resolve", subjectType: "User", subjectId: id, before: { riskFlags: u.riskFlags }, after: { riskFlags: next, resolved: flag }, reason: why }, tx);
  });
  return { riskFlags: next };
}

// ——————————————————————————— Export & deletion ———————————————————————————

/** The user's own data. No secrets, no TOTP material, no IP hashes, no decrypted (or encrypted) evidence. */
export async function exportUserData(actor: Actor, id: string) {
  assertCan(actor, "users.export");
  const u = await load(id);
  assertActOn(actor, u, { allowSelf: true, allowDeleted: true });
  const [cases, orders, entitlements, watchlist, notifications, tickets, savedConfigs, sessions] = await Promise.all([
    db.case.findMany({ where: { reporterId: id }, orderBy: { createdAt: "asc" } }),
    db.order.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
    db.entitlement.findMany({ where: { userId: id }, orderBy: { startsAt: "asc" } }),
    db.watchlistItem.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
    db.notification.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
    db.ticket.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, include: { messages: { orderBy: { createdAt: "asc" } } } }),
    db.savedConfig.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
    db.session.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
  ]);
  const [widgets, apiKeys] = await Promise.all([
    db.widget.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
    db.apiKey.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } }),
  ]);
  const data = {
    exportedAt: new Date().toISOString(),
    notice: "Case evidence is stored encrypted and is not included in this export. Internal staff notes and security data are not user data and are excluded.",
    profile: {
      id: u.id, steamId: u.steamId, personaName: u.personaName, avatarUrl: u.avatarUrl, profileUrl: u.profileUrl, email: u.email, emailVerifiedAt: u.emailVerifiedAt,
      state: u.state, locale: u.locale, country: u.country, acquisitionChannel: u.acquisitionChannel, utmSource: u.utmSource, utmMedium: u.utmMedium, utmCampaign: u.utmCampaign,
      consent: u.consent, notifyPrefs: u.notifyPrefs, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt, lastActiveAt: u.lastActiveAt, deletedAt: u.deletedAt,
    },
    cases: cases.map((c) => ({ publicId: c.publicId, targetSteamId: c.targetSteamId, targetName: c.targetName, reason: c.reason, status: c.status, enhanced: c.enhanced, hasStoredEvidence: !!(c.evidenceEnc || c.evidenceItemsEnc), createdAt: c.createdAt, submittedMarkedAt: c.submittedMarkedAt, archivedAt: c.archivedAt, removedAt: c.removedAt })),
    orders: orders.map((o) => ({ publicId: o.publicId, product: o.product, priceUsdCents: o.priceUsdCents, status: o.status, payCurrency: o.payCurrency, createdAt: o.createdAt, confirmedAt: o.confirmedAt })),
    predictions: await db.predictionRead.findMany({where:{userId:id},select:{matchId:true,openedAt:true,forecast:true}}),
    entitlements: entitlements.map((e) => ({ product: e.product, source: e.source, startsAt: e.startsAt, expiresAt: e.expiresAt, revokedAt: e.revokedAt })),
    watchlist: watchlist.map((w) => ({ targetSteamId: w.targetSteamId, targetName: w.targetName, source: w.source, notify: w.notify, createdAt: w.createdAt, expiresAt: w.expiresAt })),
    notifications: notifications.map((n) => ({ type: n.type, channel: n.channel, subject: n.subject, body: n.body, status: n.status, createdAt: n.createdAt, readAt: n.readAt })),
    tickets: tickets.map((t) => ({ reference: t.publicId, category: t.category, subject: t.subject, status: t.status, createdAt: t.createdAt, messages: t.messages.map((m) => ({ fromStaff: m.fromStaff, body: m.body, createdAt: m.createdAt })) })),
    savedConfigs: savedConfigs.map((s) => ({ tool: s.tool, name: s.name, data: s.data, createdAt: s.createdAt })),
    widgets: widgets.map((w) => ({ publicId: w.publicId, tool: w.toolSlug, name: w.name, siteDomain: w.siteDomain, createdAt: w.createdAt, disabledAt: w.disabledAt })),
    apiKeys: apiKeys.map((k) => ({ name: k.name, prefix: `cs2p_${k.prefix}`, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, revokedAt: k.revokedAt })),
    sessions: sessions.map((s) => ({ createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, userAgent: s.userAgent, revokedAt: s.revokedAt })),
    feedback: await exportFeedback(id),
    configLibrary: await exportLibrary(id),
    shareCards: await exportShares(id),
    community: await exportCommunity(id),
  };
  await audit({ ...logAs(actor), action: "user.export", subjectType: "User", subjectId: id, after: { cases: cases.length, orders: orders.length, tickets: tickets.length, notifications: notifications.length } });
  return data;
}

/**
 * Deletion / anonymisation. Private data is removed, the account row is anonymised and marked DELETED.
 * Orders (and their entitlement rows, revoked) are kept for accounting. The SteamID is kept on the anonymised row
 * because sign-in uses it to refuse re-creating a deleted account.
 */
export async function deleteUser(actor: Actor, id: string, reason: string) {
  assertCan(actor, "users.delete");
  const why = reasonOf(reason);
  const u = await load(id);
  if (u.state === "DELETED") throw new HttpError(409, "This account is already deleted.", "already");
  if (u.role === "OWNER") throw new HttpError(403, "An OWNER account cannot be deleted. Demote it first (never the last OWNER).", "owner");
  assertActOn(actor, u);
  return db.$transaction(async (tx) => {
    const now = new Date();
    const sessions = await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now, revokedReason: "account deleted" } });
    await tx.session.updateMany({ where: { userId: id }, data: { userAgent: null, ipHash: null } });
    const cases = await tx.case.deleteMany({ where: { reporterId: id } });
    const watchlist = await tx.watchlistItem.deleteMany({ where: { userId: id } });
    const savedConfigs = await tx.savedConfig.deleteMany({ where: { userId: id } });
    await tx.matchRecord.deleteMany({ where: { userId: id } });
    await tx.userFavorite.deleteMany({ where: { userId: id } });
    await tx.dashboardLayout.deleteMany({ where: { userId: id } });
    await tx.coachMessage.deleteMany({ where: { userId: id } });
    await tx.demoAnalysis.deleteMany({ where: { userId: id } }); // temp files of queued demos are removed by demo.cleanup
    // Votes and ratings go; unreviewed suggestions go; public roadmap items stay without any link to the account.
    await eraseFeedback(tx, id);
    // Published library configs (with their ratings/favourites/reports), the user's own ratings and favourites, and share links.
    await eraseLibrary(tx, id);
    await eraseShares(tx, id);
    // Team Finder listing, contact requests, blocks, team memberships and unfinished tournaments they organized.
    await eraseCommunity(tx, id);
    await tx.giveawayEntry.deleteMany({ where: { userId: id } }); // giveaway entry with its encrypted email and trade link
    // A deleted account must not reappear on the public inventory leaderboard through discovery.
    await tx.inventoryExclusion.upsert({ where: { steamId: u.steamId }, create: { steamId: u.steamId, reason: "CS2Police account deleted", source: "system", by: actor.id }, update: {} });
    await tx.inventoryLeaderboardEntry.deleteMany({ where: { OR: [{ userId: id }, { steamId: u.steamId }] } });
    await tx.inventorySnapshot.deleteMany({ where: { steamId: u.steamId } });
    await tx.inventoryCrawlQueue.deleteMany({ where: { steamId: u.steamId } });
    // Skin Intelligence: value history (by SteamID), watchlist/wishlist, portfolio and price alerts.
    await tx.inventoryValuePoint.deleteMany({ where: { steamId: u.steamId } });
    await tx.priceAlert.deleteMany({ where: { userId: id } });
    await tx.skinListItem.deleteMany({ where: { userId: id } });
    await tx.portfolioHolding.deleteMany({ where: { userId: id } });
    const notifications = await tx.notification.deleteMany({ where: { userId: id } });
    await tx.emailVerification.deleteMany({ where: { userId: id } });
    // Widgets (their load counts cascade) and developer API keys go with the account.
    await tx.widget.deleteMany({ where: { userId: id } });
    await tx.apiKey.deleteMany({ where: { userId: id } });
    // Notification settings, push subscriptions, the send ledger and esports follows.
    await tx.notificationSetting.deleteMany({ where: { userId: id } });
    await tx.notificationTopicPref.deleteMany({ where: { userId: id } });
    await tx.pushSubscription.deleteMany({ where: { userId: id } });
    await tx.notificationDispatch.deleteMany({ where: { userId: id } });
    await tx.esportsFollow.deleteMany({ where: { userId: id } });
    await tx.translationReview.updateMany({ where: { reviewerId: id }, data: { reviewerId: null, reviewerName: null } }); // reviewer attribution on translation approvals
    // Support history: contact address and the user's own message text are removed; staff replies stay for the record.
    await tx.ticketMessage.updateMany({ where: { ticket: { userId: id }, fromStaff: false }, data: { body: "[removed: account deleted]" } });
    await tx.predictionRead.deleteMany({ where: {userId:id} });
    await tx.ticket.updateMany({ where: { userId: id }, data: { email: null } });
    const entitlements = await tx.entitlement.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now, revokedById: actor.id, revokeReason: "account deleted" } });
    await tx.user.update({
      where: { id },
      data: {
        personaName: "Deleted user", avatarUrl: null, profileUrl: null, email: null, emailLogin: null, emailVerifiedAt: null, role: "USER", state: "DELETED", deletedAt: now, suspendedReason: null,
        utmSource: null, utmMedium: null, utmCampaign: null, riskFlags: [], consent: {}, notifyPrefs: {}, totpSecretEnc: null, totpEnabledAt: null,
      },
    });
    const removed = { sessionsRevoked: sessions.count, cases: cases.count, watchlist: watchlist.count, savedConfigs: savedConfigs.count, notifications: notifications.count, entitlementsRevoked: entitlements.count };
    await audit({ ...logAs(actor), action: "user.delete", subjectType: "User", subjectId: id, before: { state: u.state, role: u.role }, after: { state: "DELETED", removed, ordersKept: true }, reason: why }, tx);
    return { state: "DELETED" as const, removed };
  });
}

// ——————————————————————————— Bulk ———————————————————————————

export const BULK_LIMIT = 100;
export const BULK_ACTIONS = ["suspend", "unsuspend", "restrict_reporting", "revoke_sessions", "notice"] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];
export const BULK_LABEL: Record<BulkAction, string> = { suspend: "Suspend", unsuspend: "Unsuspend", restrict_reporting: "Restrict reporting", revoke_sessions: "Revoke sessions", notice: "Send notice" };

export type BulkRow = { id: string; personaName: string; steamId: string | null; role: Role | null };
export type BulkPreview = { action: BulkAction; eligible: BulkRow[]; skipped: (BulkRow & { why: string })[] };

function bulkIds(ids: string[]): string[] {
  const uniq = [...new Set(ids.filter((x) => typeof x === "string" && x.length > 0))];
  if (uniq.length === 0) throw new HttpError(400, "Select at least one user.", "validation");
  if (uniq.length > BULK_LIMIT) throw new HttpError(400, `A bulk action can target at most ${BULK_LIMIT} users at a time.`, "bulk_limit");
  return uniq;
}

/** Lists exactly who a bulk action would affect and who is skipped, and why. Changes nothing. */
export async function bulkPreview(actor: Actor, action: BulkAction, ids: string[]): Promise<BulkPreview> {
  assertCan(actor, "users.bulk");
  assertCan(actor, action === "notice" ? "users.notify" : "users.moderate");
  if (!BULK_ACTIONS.includes(action)) throw new HttpError(400, "Unsupported bulk action.", "validation");
  const uniq = bulkIds(ids);
  const users = await db.user.findMany({ where: { id: { in: uniq } } });
  const by = new Map(users.map((u) => [u.id, u]));
  const live = action === "revoke_sessions" ? new Set((await db.session.findMany({ where: { userId: { in: uniq }, revokedAt: null, expiresAt: { gt: new Date() } }, select: { userId: true }, distinct: ["userId"] })).map((s) => s.userId)) : null;
  const out: BulkPreview = { action, eligible: [], skipped: [] };
  for (const id of uniq) {
    const u = by.get(id);
    if (!u) { out.skipped.push({ id, personaName: "Unknown", steamId: null, role: null, why: "user not found" }); continue; }
    const row: BulkRow = { id, personaName: u.personaName, steamId: u.steamId, role: u.role };
    let why = actBlock(actor, u);
    if (!why && u.role === "OWNER") why = "OWNER accounts are excluded from bulk actions";
    if (!why) {
      if (action === "suspend" && u.state === "SUSPENDED") why = "already suspended";
      else if (action === "unsuspend" && u.state !== "SUSPENDED") why = "not suspended";
      else if (action === "restrict_reporting" && u.restrictReporting) why = "reporting already restricted";
      else if (action === "revoke_sessions" && !live!.has(id)) why = "no active sessions";
      else if (action === "notice" && u.state !== "ACTIVE") why = "account is suspended and cannot read in-app notices";
    }
    if (why) out.skipped.push({ ...row, why }); else out.eligible.push(row);
  }
  return out;
}

export async function bulkApply(actor: Actor, action: BulkAction, ids: string[], reason: string, notice?: { subject: string; body: string }) {
  const why = reasonOf(reason);
  const preview = await bulkPreview(actor, action, ids);
  if (action === "notice" && (!notice || notice.subject.trim().length < 3 || notice.body.trim().length < 5)) throw new HttpError(400, "A subject and a message are required for a bulk notice.", "validation");
  const done: string[] = []; const failed: { id: string; error: string }[] = [];
  for (const u of preview.eligible) {
    try {
      if (action === "suspend") await suspendUser(actor, u.id, why);
      else if (action === "unsuspend") await unsuspendUser(actor, u.id, why);
      else if (action === "restrict_reporting") await setRestriction(actor, u.id, "reporting", true, why);
      else if (action === "revoke_sessions") await revokeSessions(actor, u.id, why);
      else await sendNotice(actor, u.id, { subject: notice!.subject, body: notice!.body, email: false }, why);
      done.push(u.id);
    } catch (e) {
      failed.push({ id: u.id, error: e instanceof HttpError ? e.message : "unexpected error" });
    }
  }
  await audit({ ...logAs(actor), action: "user.bulk", subjectType: "User", subjectId: "bulk", before: { requested: preview.eligible.length + preview.skipped.length }, after: { action, affected: done, skipped: preview.skipped.map((s) => ({ id: s.id, why: s.why })), failed }, reason: why });
  return { action, affected: done.length, skipped: preview.skipped, failed };
}

// ——————————————————————————— Staff ———————————————————————————

export async function promoteBySteamId(actor: Actor, steamId: string, role: Role, reason: string) {
  assertCan(actor, "staff.manage");
  const u = await db.user.findUnique({ where: { steamId: steamId.trim() } });
  if (!u) throw new HttpError(404, "No account with that SteamID64 exists. The person must sign in with Steam once before they can be given a role.", "not_found");
  const r = await assignRole(actor, u.id, role, reason);
  return { ...r, userId: u.id };
}

/** Clears a staff member's second factor so they must enrol again, and ends their sessions. */
export async function resetTwoFactor(actor: Actor, id: string, reason: string) {
  assertCan(actor, "staff.manage");
  const why = reasonOf(reason);
  const u = await load(id);
  if (u.id === actor.id) throw new HttpError(403, "You cannot reset your own two-factor authentication.", "self");
  assertActOn(actor, u);
  if (u.role === "USER") throw new HttpError(409, "This account is not a staff account.", "not_staff");
  return db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { totpSecretEnc: null, totpEnabledAt: null } });
    const s = await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "2FA reset" } });
    await audit({ ...logAs(actor), action: "staff.2fa_reset", subjectType: "User", subjectId: id, before: { secondFactor: u.totpEnabledAt ? "enrolled" : "not enrolled" }, after: { secondFactor: "not enrolled", sessionsRevoked: s.count }, reason: why }, tx);
    return { sessionsRevoked: s.count };
  });
}

// ——————————————————————————— Metrics ———————————————————————————

const weekStart = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };

export type Cohort = { week: string; weekEnd: string; size: number; /** retained[k-1] = share still active in week k or later; null = that week has not started yet or the cohort is empty */ retained: (number | null)[] };

export async function userMetrics(weeks = 8) {
  const now = new Date();
  const d30 = new Date(now.getTime() - 30 * DAY);
  const first = new Date(weekStart(now).getTime() - (weeks - 1) * 7 * DAY);
  const [total, deleted, active30, new7, new30, returning, withCase, withOrder, churn, cohortUsers] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { state: "DELETED" } }),
    db.user.count({ where: { lastActiveAt: { gte: d30 } } }),
    db.user.count({ where: { createdAt: { gte: new Date(now.getTime() - 7 * DAY) } } }),
    db.user.count({ where: { createdAt: { gte: d30 } } }),
    db.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "User" WHERE "lastActiveAt" IS NOT NULL AND "lastActiveAt" >= "createdAt" + interval '1 day'`,
    db.case.findMany({ distinct: ["reporterId"], select: { reporterId: true } }),
    db.order.findMany({ where: { status: "CONFIRMED" }, distinct: ["userId"], select: { userId: true } }),
    db.user.count({ where: { state: "ACTIVE", OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: d30 } }] } }),
    db.user.findMany({ where: { createdAt: { gte: first } }, select: { createdAt: true, lastActiveAt: true } }),
  ]);
  const cohorts: Cohort[] = [];
  for (let i = 0; i < weeks; i++) {
    const start = new Date(first.getTime() + i * 7 * DAY); const end = new Date(start.getTime() + 7 * DAY);
    const members = cohortUsers.filter((u) => u.createdAt >= start && u.createdAt < end);
    const retained: (number | null)[] = [];
    for (let k = 1; k < weeks; k++) {
      const from = new Date(start.getTime() + k * 7 * DAY);
      retained.push(from > now || members.length === 0 ? null : members.filter((u) => u.lastActiveAt && u.lastActiveAt >= from).length / members.length);
    }
    cohorts.push({ week: start.toISOString().slice(0, 10), weekEnd: new Date(end.getTime() - DAY).toISOString().slice(0, 10), size: members.length, retained });
  }
  const tools = await db.event.groupBy({ by: ["tool"], where: { name: "tool_complete", ts: { gte: d30 }, tool: { not: null } }, _count: { _all: true } });
  return {
    total, deleted, active30, new7, new30, returning: Number(returning[0]?.n ?? 0), withCase: withCase.length, withOrder: withOrder.length, churn, cohorts,
    tools: tools.map((t) => ({ tool: t.tool as string, count: t._count._all })).sort((a, b) => b.count - a.count).slice(0, 25),
  };
}

// ——————————————————————————— Audit viewer filter (shared by the page and the CSV export) ———————————————————————————

export function auditWhere(get: (k: string) => string | undefined, q: string, from?: Date, to?: Date): Prisma.AuditLogWhereInput {
  const s = (k: string) => (get(k) ?? "").trim().slice(0, 100) || undefined;
  const and: Prisma.AuditLogWhereInput[] = [];
  const actor = s("actor"); const action = s("action"); const subjectType = s("subjectType"); const subjectId = s("subjectId");
  if (actor) and.push(actor === "system" ? { actorId: null } : { actorId: actor });
  if (action) and.push({ action: action.endsWith("*") ? { startsWith: action.slice(0, -1) } : action });
  if (subjectType) and.push({ subjectType });
  if (subjectId) and.push({ subjectId });
  if (q) and.push({ OR: [{ action: { contains: q, mode: "insensitive" } }, { reason: { contains: q, mode: "insensitive" } }, { subjectId: q }, { actorId: q }] });
  if (from || to) and.push({ createdAt: { gte: from, lte: to && to.getUTCHours() === 0 && to.getUTCMinutes() === 0 ? new Date(to.getTime() + 86400_000 - 1) : to } });
  return and.length ? { AND: and } : {};
}

// ——————————————————————————— Downloads ———————————————————————————

/**
 * File download helper for permissioned exports. With `?wrap=1` the file is returned inside JSON so the admin
 * client can run the TOTP re-auth prompt and then save it; without it the file is returned directly.
 */
export function download(req: Request, filename: string, mime: "text/csv" | "application/json", content: string): Response {
  if (new URL(req.url).searchParams.get("wrap") === "1") return json({ filename, mime, content });
  if (mime === "text/csv") return csvResponse(filename, content);
  return new Response(content, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
