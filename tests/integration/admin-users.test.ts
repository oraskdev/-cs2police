import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role, User } from "@prisma/client";

process.env.RESEND_API_KEY = ""; // never send real email from tests

import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import {
  actBlock, addNote, addRiskFlag, assignRole, bulkApply, bulkPreview, deleteUser, exportUserData, grantPremium, listUsers, parseUserFilters,
  promoteBySteamId, resetTwoFactor, resolveRiskFlag, revokePremium, revokeSessions, sendNotice, setRestriction, suspendUser, unsuspendUser,
  BULK_LIMIT, type Actor,
} from "@/lib/admin/users";
import { replyToTicket, updateTicket } from "@/lib/admin/support";

// Clearly synthetic accounts: 7656119800007xxxx is reserved for this file.
const PREFIX = "7656119800007";
let seq = 0;
const sid = () => `${PREFIX}${String(++seq).padStart(4, "0")}`;

async function mk(role: Role = "USER", data: Partial<User> = {}): Promise<User> {
  const steamId = sid();
  return db.user.create({ data: { steamId, personaName: `Synthetic ${role} ${steamId.slice(-4)}`, role, profileUrl: `https://steamcommunity.com/profiles/${steamId}`, ...data } as never });
}
const as = (u: User): Actor => ({ id: u.id, role: u.role, ipHash: "test-ip-hash" });
const session = (userId: string, extra: Record<string, unknown> = {}) =>
  db.session.create({ data: { userId, tokenHash: `test-${userId}-${Math.random().toString(36).slice(2)}`, expiresAt: new Date(Date.now() + 3600_000), userAgent: "vitest", ipHash: "hash", ...extra } });
const lastAudit = (subjectId: string, action: string) => db.auditLog.findFirst({ where: { subjectId, action }, orderBy: { createdAt: "desc" } });

async function rejects(p: Promise<unknown>, status: number, code?: string) {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e, "expected the call to be rejected").toBeInstanceOf(HttpError);
  expect((e as HttpError).status).toBe(status);
  if (code) expect((e as HttpError).code).toBe(code);
}

async function cleanup() {
  const users = await db.user.findMany({ where: { steamId: { startsWith: PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;
  await db.entitlement.deleteMany({ where: { userId: { in: ids } } });
  await db.order.deleteMany({ where: { userId: { in: ids } } }); // orders are onDelete: Restrict
  await db.ticket.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } }); // cascades sessions, cases, notes, notifications…
  // AuditLog rows are append-only by database trigger and intentionally remain.
}

let owner: User, owner2: User, admin: User, admin2: User, support: User, support2: User;

beforeAll(async () => {
  await cleanup();
  owner = await mk("OWNER"); owner2 = await mk("OWNER"); admin = await mk("ADMIN"); admin2 = await mk("ADMIN"); support = await mk("SUPPORT"); support2 = await mk("SUPPORT");
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("suspend / unsuspend", () => {
  let target: User;
  beforeEach(async () => { target = await mk(); });

  it("suspending revokes every session and writes an audit row with before/after", async () => {
    await session(target.id); await session(target.id);
    const r = await suspendUser(as(support), target.id, "Repeated abusive reports");
    expect(r.sessionsRevoked).toBe(2);
    const u = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(u.state).toBe("SUSPENDED");
    expect(u.suspendedReason).toBe("Repeated abusive reports");
    expect(await db.session.count({ where: { userId: target.id, revokedAt: null } })).toBe(0);
    const a = await lastAudit(target.id, "user.suspend");
    expect(a).toMatchObject({ actorId: support.id, actorRole: "SUPPORT", subjectType: "User", reason: "Repeated abusive reports", ipHash: "test-ip-hash" });
    expect(a!.before).toEqual({ state: "ACTIVE" });
    expect(a!.after).toEqual({ state: "SUSPENDED", sessionsRevoked: 2 });
  });

  it("requires a reason and refuses to suspend twice", async () => {
    await rejects(suspendUser(as(support), target.id, "  no "), 400, "reason_required");
    await suspendUser(as(support), target.id, "Valid reason here");
    await rejects(suspendUser(as(support), target.id, "Valid reason here"), 409, "already");
  });

  it("unsuspend restores the ACTIVE state and is audited", async () => {
    await suspendUser(as(admin), target.id, "Temporary suspension");
    await unsuspendUser(as(admin), target.id, "Appeal accepted");
    const u = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(u.state).toBe("ACTIVE"); expect(u.suspendedReason).toBeNull();
    const a = await lastAudit(target.id, "user.unsuspend");
    expect(a!.before).toMatchObject({ state: "SUSPENDED" }); expect(a!.after).toEqual({ state: "ACTIVE" });
    await rejects(unsuspendUser(as(admin), target.id, "Appeal accepted"), 409, "already");
  });

  it("returns 404 for an unknown user", async () => {
    await rejects(suspendUser(as(admin), "does-not-exist", "Valid reason here"), 404, "not_found");
  });
});

describe("rank rules", () => {
  it("nobody acts on an equal or higher role unless they are an OWNER", async () => {
    await rejects(suspendUser(as(support), support2.id, "Valid reason here"), 403, "forbidden_target"); // equal
    await rejects(suspendUser(as(support), admin.id, "Valid reason here"), 403, "forbidden_target"); // higher
    await rejects(suspendUser(as(admin), admin2.id, "Valid reason here"), 403, "forbidden_target"); // equal
    await rejects(suspendUser(as(admin), owner.id, "Valid reason here"), 403, "forbidden_target"); // higher
    await rejects(setRestriction(as(support), admin.id, "reporting", true, "Valid reason here"), 403, "forbidden_target");
    await rejects(addNote(as(support), admin.id, "a note"), 403, "forbidden_target");
    await rejects(revokeSessions(as(support), admin.id, "Valid reason here"), 403, "forbidden_target");
    await rejects(deleteUser(as(admin), admin2.id, "Valid reason here"), 403, "forbidden_target");
    expect((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).state).toBe("ACTIVE");
  });

  it("an ADMIN can act on lower roles and an OWNER on anyone else", async () => {
    const s = await mk("SUPPORT"); const a = await mk("ADMIN");
    await suspendUser(as(admin), s.id, "Lower role, allowed");
    await suspendUser(as(owner), a.id, "Owner may act on admin");
    expect((await db.user.findUniqueOrThrow({ where: { id: s.id } })).state).toBe("SUSPENDED");
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).state).toBe("SUSPENDED");
  });

  it("staff cannot suspend, restrict or delete themselves", async () => {
    await rejects(suspendUser(as(owner), owner.id, "Valid reason here"), 403, "forbidden_target");
    await rejects(suspendUser(as(admin), admin.id, "Valid reason here"), 403, "forbidden_target");
    expect(actBlock(as(owner), owner)).toBe("this is your own account");
  });
});

describe("role assignment", () => {
  it("is allowed only for an OWNER", async () => {
    const t = await mk();
    await rejects(assignRole(as(admin), t.id, "SUPPORT", "Valid reason here"), 403, "forbidden");
    await rejects(assignRole(as(support), t.id, "SUPPORT", "Valid reason here"), 403, "forbidden");
    await rejects(assignRole({ id: t.id, role: "USER" }, t.id, "OWNER", "Valid reason here"), 403, "forbidden");
    await rejects(promoteBySteamId(as(admin), t.steamId, "SUPPORT", "Valid reason here"), 403, "forbidden");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.id } })).role).toBe("USER");
  });

  it("an OWNER can promote and demote; sessions end; audit has before/after", async () => {
    const t = await mk(); await session(t.id);
    const r = await promoteBySteamId(as(owner), t.steamId, "SUPPORT", "New support hire");
    expect(r).toMatchObject({ role: "SUPPORT", sessionsRevoked: 1, userId: t.id });
    const a = await lastAudit(t.id, "user.role_assign");
    expect(a!.before).toEqual({ role: "USER" }); expect(a!.after).toEqual({ role: "SUPPORT", sessionsRevoked: 1 });
    await rejects(assignRole(as(owner), t.id, "SUPPORT", "Valid reason here"), 409, "already");
    await assignRole(as(owner), t.id, "USER", "Left the team");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.id } })).role).toBe("USER");
  });

  it("nobody can change their own role, and unknown SteamIDs are a 404", async () => {
    await rejects(assignRole(as(owner), owner.id, "ADMIN", "Valid reason here"), 403, "self");
    await rejects(promoteBySteamId(as(owner), "76561198000079999", "SUPPORT", "Valid reason here"), 404, "not_found");
  });

  it("suspended accounts cannot be given a staff role", async () => {
    const t = await mk("USER", { state: "SUSPENDED" });
    await rejects(assignRole(as(owner), t.id, "SUPPORT", "Valid reason here"), 409, "not_active");
  });
});

describe("last OWNER protection", () => {
  it("an OWNER can never be deleted, by anyone", async () => {
    await rejects(deleteUser(as(owner), owner2.id, "Valid reason here"), 403, "owner");
    await rejects(deleteUser(as(admin), owner2.id, "Valid reason here"), 403, "owner");
  });

  it("the last active OWNER cannot be demoted or suspended", async (ctx) => {
    // The rule is database-wide. If another suite left an active OWNER in the shared test DB, the precondition cannot be built.
    const foreign = await db.user.count({ where: { role: "OWNER", state: "ACTIVE", NOT: { steamId: { startsWith: PREFIX } } } });
    if (foreign > 0) return ctx.skip();
    const sole = await mk("OWNER");
    const mine = await db.user.findMany({ where: { role: "OWNER", steamId: { startsWith: PREFIX }, id: { not: sole.id } } });
    // Park the other synthetic owners as SUSPENDED so `sole` is the only active OWNER; one of them acts.
    await db.user.updateMany({ where: { id: { in: mine.map((m) => m.id) } }, data: { state: "SUSPENDED" } });
    try {
      const actor: Actor = { id: owner2.id, role: "OWNER" };
      await rejects(assignRole(actor, sole.id, "ADMIN", "Valid reason here"), 409, "last_owner");
      await rejects(suspendUser(actor, sole.id, "Valid reason here"), 409, "last_owner");
      await rejects(deleteUser(actor, sole.id, "Valid reason here"), 403, "owner");
      const u = await db.user.findUniqueOrThrow({ where: { id: sole.id } });
      expect(u.role).toBe("OWNER"); expect(u.state).toBe("ACTIVE");
    } finally {
      await db.user.updateMany({ where: { id: { in: mine.map((m) => m.id) } }, data: { state: "ACTIVE" } });
    }
    // With a second active OWNER present, demotion is allowed again.
    await assignRole(as(owner), sole.id, "ADMIN", "Second owner exists now");
    expect((await db.user.findUniqueOrThrow({ where: { id: sole.id } })).role).toBe("ADMIN");
  });
});

describe("premium entitlement", () => {
  it("grant and revoke are permissioned and audited, and can be tied to the user's own case", async () => {
    const t = await mk(); const other = await mk();
    const c = await db.case.create({ data: { publicId: `CSP-T${t.steamId.slice(-4)}A`, reporterId: t.id, targetSteamId: "76561198000070000", reason: "griefing" } });
    const foreignCase = await db.case.create({ data: { publicId: `CSP-T${other.steamId.slice(-4)}B`, reporterId: other.id, targetSteamId: "76561198000070000", reason: "griefing" } });

    await rejects(grantPremium(as(support), t.id, "Goodwill grant"), 403, "forbidden");
    await rejects(grantPremium(as(admin), t.id, "Goodwill grant", foreignCase.publicId), 404, "not_found");

    const g = await grantPremium(as(admin), t.id, "Goodwill grant", c.publicId);
    const e = await db.entitlement.findUniqueOrThrow({ where: { id: g.entitlementId } });
    expect(e).toMatchObject({ userId: t.id, source: "ADMIN_GRANT", grantedById: admin.id, caseId: c.id, reason: "Goodwill grant", revokedAt: null });
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).enhanced).toBe(true);
    const ga = await lastAudit(t.id, "entitlement.grant");
    expect(ga).toMatchObject({ actorId: admin.id, actorRole: "ADMIN", reason: "Goodwill grant" });
    expect(ga!.after).toMatchObject({ entitlementId: e.id, caseId: c.id });
    await rejects(grantPremium(as(admin), t.id, "Goodwill grant", c.publicId), 409, "already");

    await rejects(revokePremium(as(support), t.id, e.id, "Granted in error"), 403, "forbidden");
    await rejects(revokePremium(as(admin), other.id, e.id, "Granted in error"), 404, "not_found"); // not this user's entitlement
    await revokePremium(as(admin), t.id, e.id, "Granted in error");
    const e2 = await db.entitlement.findUniqueOrThrow({ where: { id: e.id } });
    expect(e2.revokedAt).not.toBeNull(); expect(e2.revokedById).toBe(admin.id); expect(e2.revokeReason).toBe("Granted in error");
    expect((await db.case.findUniqueOrThrow({ where: { id: c.id } })).enhanced).toBe(false);
    const ra = await lastAudit(t.id, "entitlement.revoke");
    expect(ra).toMatchObject({ actorId: admin.id, reason: "Granted in error" });
    await rejects(revokePremium(as(admin), t.id, e.id, "Granted in error"), 409, "already");
  });
});

describe("restrictions, sessions, notices, notes, flags", () => {
  it("restrict / unrestrict reporting and checkout with audit", async () => {
    const t = await mk();
    await setRestriction(as(support), t.id, "reporting", true, "Report spam");
    await setRestriction(as(support), t.id, "checkout", true, "Chargeback risk");
    let u = await db.user.findUniqueOrThrow({ where: { id: t.id } });
    expect([u.restrictReporting, u.restrictCheckout]).toEqual([true, true]);
    const a = await lastAudit(t.id, "user.restrict_reporting");
    expect(a!.before).toEqual({ restrictReporting: false }); expect(a!.after).toEqual({ restrictReporting: true });
    await rejects(setRestriction(as(support), t.id, "reporting", true, "Report spam"), 409, "already");
    await setRestriction(as(support), t.id, "reporting", false, "Appeal accepted");
    u = await db.user.findUniqueOrThrow({ where: { id: t.id } });
    expect([u.restrictReporting, u.restrictCheckout]).toEqual([false, true]);
    expect(await lastAudit(t.id, "user.unrestrict_reporting")).not.toBeNull();
  });

  it("revokes a single session only when it belongs to that user", async () => {
    const t = await mk(); const other = await mk();
    const s1 = await session(t.id); const s2 = await session(t.id); const foreign = await session(other.id);
    await rejects(revokeSessions(as(support), t.id, "Stolen device", foreign.id), 404, "not_found");
    expect((await revokeSessions(as(support), t.id, "Stolen device", s1.id)).sessionsRevoked).toBe(1);
    expect((await db.session.findUniqueOrThrow({ where: { id: s2.id } })).revokedAt).toBeNull();
    expect((await db.session.findUniqueOrThrow({ where: { id: foreign.id } })).revokedAt).toBeNull();
    expect((await revokeSessions(as(support), t.id, "Stolen device")).sessionsRevoked).toBe(1);
    expect((await lastAudit(t.id, "user.sessions_revoke"))!.after).toMatchObject({ sessionsRevoked: 1 });
  });

  it("revoking your own sessions keeps the one in use", async () => {
    const me = await mk("SUPPORT");
    const cur = await session(me.id); await session(me.id);
    const r = await revokeSessions({ ...as(me), sessionId: cur.id }, me.id, "Signing out elsewhere");
    expect(r.sessionsRevoked).toBe(1);
    expect((await db.session.findUniqueOrThrow({ where: { id: cur.id } })).revokedAt).toBeNull();
  });

  it("a notice always creates an in-app notification and reports the email outcome honestly", async () => {
    const t = await mk("USER", { email: "synthetic@example.invalid", emailVerifiedAt: new Date() });
    const r = await sendNotice(as(support), t.id, { subject: "About your account", body: "Please review our reporting rules.", email: true }, "Policy reminder");
    expect(r.inApp).toBe("SENT");
    expect(r.email).toBe("SKIPPED"); // email is not configured in tests, so nothing is sent and nothing is claimed
    expect(r.emailDetail).toBeTruthy();
    const n = await db.notification.findUniqueOrThrow({ where: { id: r.notificationId } });
    expect(n).toMatchObject({ userId: t.id, type: "admin_notice", channel: "inapp", subject: "About your account", status: "SENT" });
    expect((await lastAudit(t.id, "user.notice"))!.after).toMatchObject({ delivery: { inApp: "SENT", mail: "SKIPPED" } });

    const noMail = await mk();
    const r2 = await sendNotice(as(support), noMail.id, { subject: "About your account", body: "Please review our reporting rules.", email: true }, "Policy reminder");
    expect(r2).toMatchObject({ email: "SKIPPED", emailDetail: "user has no verified email address" });
    await rejects(sendNotice(as(support), noMail.id, { subject: "x", body: "y" }, "Policy reminder"), 400, "validation");
  });

  it("internal notes and risk flags", async () => {
    const t = await mk();
    const n = await addNote(as(support), t.id, "Spoke to the user on ticket T-123.");
    expect(await db.userNote.findUniqueOrThrow({ where: { id: n.noteId } })).toMatchObject({ userId: t.id, authorId: support.id });
    await addRiskFlag(as(support), t.id, "report_spam", "Ten identical cases");
    await rejects(addRiskFlag(as(support), t.id, "report_spam", "Ten identical cases"), 409, "already");
    await rejects(addRiskFlag(as(support), t.id, "Bad Flag!", "Ten identical cases"), 400, "validation");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.id } })).riskFlags).toEqual(["report_spam"]);
    await rejects(resolveRiskFlag(as(support), t.id, "missing", "Reviewed, fine"), 404, "not_found");
    await resolveRiskFlag(as(support), t.id, "report_spam", "Reviewed, fine");
    expect((await db.user.findUniqueOrThrow({ where: { id: t.id } })).riskFlags).toEqual([]);
    const a = await lastAudit(t.id, "user.flag_resolve");
    expect(a!.before).toEqual({ riskFlags: ["report_spam"] }); expect(a!.after).toMatchObject({ riskFlags: [], resolved: "report_spam" });
  });
});

describe("export and deletion", () => {
  async function populated() {
    const t = await mk("USER", { email: "delete-me@example.invalid", emailVerifiedAt: new Date(), avatarUrl: "https://example.invalid/a.png", totpSecretEnc: "v1.fake.fake.fake", riskFlags: ["x_flag"] });
    await session(t.id);
    const c = await db.case.create({ data: { publicId: `CSP-D${t.steamId.slice(-4)}`, reporterId: t.id, targetSteamId: "76561198000070001", reason: "aim_hacking", evidenceEnc: "v1.secret.evidence.blob", matchContext: "private context" } });
    await db.watchlistItem.create({ data: { userId: t.id, targetSteamId: "76561198000070001" } });
    await db.savedConfig.create({ data: { userId: t.id, tool: "crosshair", name: "mine", data: { a: 1 } } });
    await db.notification.create({ data: { userId: t.id, type: "x", subject: "s", body: "b" } });
    const o = await db.order.create({ data: { publicId: `ORD-D${t.steamId.slice(-4)}`, userId: t.id, product: "enhanced_report", caseId: c.id, priceUsdCents: 299, status: "CONFIRMED", confirmedAt: new Date() } });
    await db.entitlement.create({ data: { userId: t.id, product: "enhanced_report", source: "ORDER", orderId: o.id, caseId: c.id } });
    return { t, o };
  }

  it("export contains the user's data but no secrets, IP hashes or evidence", async () => {
    const { t } = await populated();
    await rejects(exportUserData(as(support), t.id), 403, "forbidden");
    const data = await exportUserData(as(admin), t.id);
    expect(data.profile.steamId).toBe(t.steamId);
    expect(data.cases).toHaveLength(1); expect(data.cases[0]).toMatchObject({ hasStoredEvidence: true });
    expect(data.orders).toHaveLength(1); expect(data.entitlements).toHaveLength(1); expect(data.watchlist).toHaveLength(1); expect(data.notifications).toHaveLength(1);
    const text = JSON.stringify(data);
    for (const leak of ["v1.secret.evidence.blob", "v1.fake.fake.fake", "totp", "ipHash", "tokenHash", "private context", "evidenceEnc"]) expect(text).not.toContain(leak);
    expect(await lastAudit(t.id, "user.export")).toMatchObject({ actorId: admin.id });
  });

  it("deletion anonymises the account, removes private data and keeps orders", async () => {
    const { t, o } = await populated();
    await rejects(deleteUser(as(support), t.id, "User asked for erasure"), 403, "forbidden");
    const r = await deleteUser(as(admin), t.id, "User asked for erasure");
    expect(r.removed).toMatchObject({ sessionsRevoked: 1, cases: 1, watchlist: 1, savedConfigs: 1, notifications: 1, entitlementsRevoked: 1 });

    const u = await db.user.findUniqueOrThrow({ where: { id: t.id } });
    expect(u).toMatchObject({ personaName: "Deleted user", avatarUrl: null, email: null, emailVerifiedAt: null, profileUrl: null, state: "DELETED", role: "USER", totpSecretEnc: null, riskFlags: [] });
    expect(u.deletedAt).not.toBeNull();
    expect(await db.case.count({ where: { reporterId: t.id } })).toBe(0);
    expect(await db.watchlistItem.count({ where: { userId: t.id } })).toBe(0);
    expect(await db.savedConfig.count({ where: { userId: t.id } })).toBe(0);
    expect(await db.notification.count({ where: { userId: t.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: t.id, revokedAt: null } })).toBe(0);
    expect(await db.session.count({ where: { userId: t.id, OR: [{ ipHash: { not: null } }, { userAgent: { not: null } }] } })).toBe(0);
    // Accounting records survive.
    expect(await db.order.findUnique({ where: { id: o.id } })).toMatchObject({ userId: t.id, status: "CONFIRMED", priceUsdCents: 299 });
    expect(await db.entitlement.count({ where: { userId: t.id, revokedAt: null } })).toBe(0);

    const a = await lastAudit(t.id, "user.delete");
    expect(a).toMatchObject({ actorId: admin.id, reason: "User asked for erasure" });
    expect(a!.before).toEqual({ state: "ACTIVE", role: "USER" });
    expect(a!.after).toMatchObject({ state: "DELETED", ordersKept: true });
    await rejects(deleteUser(as(admin), t.id, "User asked for erasure"), 409, "already");
    await rejects(suspendUser(as(admin), t.id, "Valid reason here"), 409, "deleted");
  });
});

describe("bulk actions", () => {
  it("preview lists exactly who is affected and who is skipped, and why; nothing changes", async () => {
    const a = await mk(); const b = await mk(); const already = await mk("USER", { state: "SUSPENDED" }); const gone = await mk("USER", { state: "DELETED" });
    const p = await bulkPreview(as(admin), "suspend", [a.id, b.id, b.id, already.id, gone.id, admin2.id, owner.id, admin.id, "missing-id"]);
    expect(p.eligible.map((e) => e.id).sort()).toEqual([a.id, b.id].sort());
    const why = Object.fromEntries(p.skipped.map((s) => [s.id, s.why]));
    expect(why[already.id]).toBe("already suspended");
    expect(why[gone.id]).toBe("account is deleted");
    expect(why[admin2.id]).toBe("equal or higher role than yours");
    expect(why[owner.id]).toBe("equal or higher role than yours");
    expect(why[admin.id]).toBe("this is your own account");
    expect(why["missing-id"]).toBe("user not found");
    expect(p.eligible.length + p.skipped.length).toBe(8); // duplicate id collapsed
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).state).toBe("ACTIVE");
  });

  it("an OWNER's bulk action still never touches OWNER accounts", async () => {
    const p = await bulkPreview(as(owner), "suspend", [owner2.id, admin2.id]);
    expect(p.eligible.map((e) => e.id)).toEqual([admin2.id]);
    expect(p.skipped[0]).toMatchObject({ id: owner2.id, why: "OWNER accounts are excluded from bulk actions" });
  });

  it("enforces the hard limit of 100 users and rejects an empty selection", async () => {
    expect(BULK_LIMIT).toBe(100);
    const ids = Array.from({ length: 101 }, (_, i) => `id-${i}`);
    await rejects(bulkPreview(as(admin), "suspend", ids), 400, "bulk_limit");
    await rejects(bulkApply(as(admin), "suspend", ids, "Valid reason here"), 400, "bulk_limit");
    await rejects(bulkPreview(as(admin), "suspend", []), 400, "validation");
    const ok = await bulkPreview(as(admin), "suspend", ids.slice(0, 100));
    expect(ok.skipped).toHaveLength(100);
  });

  it("is refused for roles without users.bulk and for unsupported actions", async () => {
    const a = await mk();
    await rejects(bulkPreview(as(support), "suspend", [a.id]), 403, "forbidden");
    await rejects(bulkApply(as(support), "suspend", [a.id], "Valid reason here"), 403, "forbidden");
    await rejects(bulkPreview(as(admin), "delete" as never, [a.id]), 400, "validation");
  });

  it("apply affects only eligible users, audits each one and writes a summary", async () => {
    const a = await mk(); const b = await mk(); const already = await mk("USER", { state: "SUSPENDED" });
    await session(a.id);
    await rejects(bulkApply(as(admin), "suspend", [a.id, b.id], "no"), 400, "reason_required");
    const r = await bulkApply(as(admin), "suspend", [a.id, b.id, already.id, admin2.id], "Coordinated report spam");
    expect(r.affected).toBe(2); expect(r.failed).toEqual([]); expect(r.skipped.map((s) => s.id).sort()).toEqual([already.id, admin2.id].sort());
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).state).toBe("SUSPENDED");
    expect((await db.user.findUniqueOrThrow({ where: { id: b.id } })).state).toBe("SUSPENDED");
    expect((await db.user.findUniqueOrThrow({ where: { id: admin2.id } })).state).toBe("ACTIVE");
    expect(await db.session.count({ where: { userId: a.id, revokedAt: null } })).toBe(0);
    expect(await lastAudit(a.id, "user.suspend")).toMatchObject({ reason: "Coordinated report spam", actorId: admin.id });
    const sum = await db.auditLog.findFirst({ where: { action: "user.bulk", actorId: admin.id }, orderBy: { createdAt: "desc" } });
    expect((sum!.after as { affected: string[] }).affected.sort()).toEqual([a.id, b.id].sort());
  });

  it("bulk notice is in-app only and needs a subject and message", async () => {
    const a = await mk();
    await rejects(bulkApply(as(admin), "notice", [a.id], "Service notice"), 400, "validation");
    const r = await bulkApply(as(admin), "notice", [a.id], "Service notice", { subject: "Maintenance", body: "Monitoring pauses tonight." });
    expect(r.affected).toBe(1);
    expect(await db.notification.count({ where: { userId: a.id, type: "admin_notice", channel: "inapp" } })).toBe(1);
  });
});

describe("staff two-factor reset", () => {
  it("clears enrolment, ends sessions, is OWNER-only and never self", async () => {
    const s = await mk("SUPPORT", { totpSecretEnc: "v1.fake.fake.fake", totpEnabledAt: new Date() });
    await session(s.id);
    await rejects(resetTwoFactor(as(admin), s.id, "Lost phone"), 403, "forbidden");
    await rejects(resetTwoFactor(as(owner), owner.id, "Lost phone"), 403, "self");
    const r = await resetTwoFactor(as(owner), s.id, "Lost phone");
    expect(r.sessionsRevoked).toBe(1);
    const u = await db.user.findUniqueOrThrow({ where: { id: s.id } });
    expect(u.totpSecretEnc).toBeNull(); expect(u.totpEnabledAt).toBeNull();
    const a = await lastAudit(s.id, "staff.2fa_reset");
    expect(a!.before).toEqual({ secondFactor: "enrolled" });
    expect(JSON.stringify(a)).not.toContain("v1.fake");
    const plain = await mk();
    await rejects(resetTwoFactor(as(owner), plain.id, "Lost phone"), 409, "not_staff");
  });
});

describe("user list filters", () => {
  const filters = (q: Record<string, string>, finance = true) => parseUserFilters((k) => q[k], finance);
  const page = { skip: 0, take: 100 };

  it("filters by state, premium, live session, spend, cases and search", async () => {
    const tag = `Filterable${Date.now()}`;
    const plain = await mk("USER", { personaName: `${tag} plain` });
    const premium = await mk("USER", { personaName: `${tag} premium`, email: "filter-hit@example.invalid", emailVerifiedAt: new Date(), country: "SE", riskFlags: ["report_spam"] });
    const unverified = await mk("USER", { personaName: `${tag} unverified`, email: "filter-miss@example.invalid" });
    const susp = await mk("USER", { personaName: `${tag} suspended`, state: "SUSPENDED" });
    await db.entitlement.create({ data: { userId: premium.id, product: "enhanced_report", source: "ADMIN_GRANT" } });
    await db.entitlement.create({ data: { userId: plain.id, product: "enhanced_report", source: "ADMIN_GRANT", revokedAt: new Date() } }); // revoked ≠ premium
    await db.order.create({ data: { publicId: `ORD-F${premium.steamId.slice(-4)}`, userId: premium.id, product: "enhanced_report", priceUsdCents: 299, status: "CONFIRMED" } });
    await db.order.create({ data: { publicId: `ORD-G${plain.steamId.slice(-4)}`, userId: plain.id, product: "enhanced_report", priceUsdCents: 299, status: "EXPIRED" } }); // unpaid ≠ spend
    await db.case.create({ data: { publicId: `CSP-F${premium.steamId.slice(-4)}`, reporterId: premium.id, targetSteamId: "76561198000070002", reason: "griefing" } });
    await session(premium.id); // lastSeenAt = now → live
    await session(plain.id, { lastSeenAt: new Date(Date.now() - 3600_000) }); // stale → not live

    const ids = async (q: Record<string, string>, finance = true) => (await listUsers(filters({ q: tag, ...q }, finance), page)).rows.map((r) => r.id).sort();
    expect(await ids({})).toEqual([plain.id, premium.id, unverified.id, susp.id].sort());
    expect(await ids({ state: "SUSPENDED" })).toEqual([susp.id]);
    expect(await ids({ premium: "yes" })).toEqual([premium.id]);
    expect(await ids({ premium: "no" })).toEqual([plain.id, unverified.id, susp.id].sort());
    expect(await ids({ live: "1" })).toEqual([premium.id]);
    expect(await ids({ minSpend: "2.99" })).toEqual([premium.id]);
    expect(await ids({ minSpend: "3" })).toEqual([]);
    expect(await ids({ minCases: "1" })).toEqual([premium.id]);
    expect(await ids({ country: "se" })).toEqual([premium.id]);
    expect(await ids({ flag: "report_spam" })).toEqual([premium.id]);
    expect(await ids({ flag: "any" })).toEqual([premium.id]);
    expect(await ids({ new: "1" })).toHaveLength(4);
    // The spend filter is ignored for viewers without finance.read.
    expect(await ids({ minSpend: "3" }, false)).toHaveLength(4);

    const row = (await listUsers(filters({ q: premium.steamId }), page)).rows[0];
    expect(row).toMatchObject({ id: premium.id, cases: 1, spendCents: 299, premium: true, verifiedEmail: "filter-hit@example.invalid" });
    expect((await listUsers(filters({ q: premium.id }), page)).rows.map((r) => r.id)).toEqual([premium.id]);
    // Email search matches verified addresses only.
    expect((await listUsers(filters({ q: "FILTER-HIT@example.invalid" }), page)).rows.map((r) => r.id)).toEqual([premium.id]);
    expect((await listUsers(filters({ q: "filter-miss@example.invalid" }), page)).rows).toEqual([]);
  });
});

describe("support inbox rules", () => {
  it("a staff reply is stored with an honest email status and moves the ticket to PENDING", async () => {
    const u = await mk();
    const t = await db.ticket.create({ data: { publicId: `T-A${u.steamId.slice(-4)}`, userId: u.id, email: "ticket@example.invalid", category: "appeal", subject: "Please review my suspension", messages: { create: { authorId: u.id, body: "I think this was a mistake, please look again." } } } });
    try {
      await rejects(replyToTicket({ id: u.id, role: "USER" }, t.id, "Hello there"), 403, "forbidden");
      await rejects(replyToTicket({ id: "x", role: "ANALYST" }, t.id, "Hello there"), 403, "forbidden");
      const r = await replyToTicket(as(support), t.id, "We have received your appeal.");
      expect(r.emailStatus).toBe("SKIPPED"); // email is not configured in tests
      const m = await db.ticketMessage.findUniqueOrThrow({ where: { id: r.messageId } });
      expect(m).toMatchObject({ fromStaff: true, authorId: support.id, emailStatus: "SKIPPED", body: "We have received your appeal." });
      const after = await db.ticket.findUniqueOrThrow({ where: { id: t.id } });
      expect(after).toMatchObject({ status: "PENDING", assigneeId: support.id });
      expect(await db.notification.count({ where: { userId: u.id, type: "support_reply" } })).toBe(1);
      expect(await lastAudit(t.id, "ticket.reply")).toMatchObject({ actorId: support.id, subjectType: "Ticket" });

      await updateTicket(as(support), t.id, { status: "CLOSED" });
      expect((await db.ticket.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("CLOSED");
      await rejects(updateTicket(as(support), t.id, { status: "CLOSED" }), 409, "already");
      await rejects(updateTicket(as(support), t.id, { status: "WEIRD" }), 400, "validation");
      await rejects(updateTicket(as(support), t.id, { assigneeId: u.id }), 400, "validation"); // not staff
      await updateTicket(as(support), t.id, { assigneeId: admin.id });
      expect((await db.ticket.findUniqueOrThrow({ where: { id: t.id } })).assigneeId).toBe(admin.id);
      expect((await lastAudit(t.id, "ticket.assign"))!.after).toMatchObject({ assigneeId: admin.id });
    } finally {
      await db.ticket.delete({ where: { id: t.id } });
    }
  });
});
