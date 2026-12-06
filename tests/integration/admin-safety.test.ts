import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { encrypt } from "@/lib/crypto";
import { getOwnCase } from "@/lib/cases";
import {
  abuseLinks, addReporterRiskFlag, caseKpis, getCaseMeta, listAbuse, listCases, moderateCase, monitoringSnapshot, requestPoll, resolveAbuse, revealEvidence,
  setReporterRestriction, SIGNAL_THRESHOLDS, type Actor,
} from "@/lib/admin/safety";

// Synthetic data only.
const TAG = `ST${Date.now().toString(36).toUpperCase()}`;
const sid = (n: number) => `765611980000172${String(n).padStart(2, "0")}`;
const SECRET = `synthetic evidence ${TAG}: demo tick 4411`;
let support: User, peer: User, reporter: User;
const extra: User[] = [];
let actor: Actor;
let seq = 0;
const abuseIds: string[] = [];

const mkCase = (u: User, target: string, data: Record<string, unknown> = {}) =>
  db.case.create({ data: { publicId: `CSP-${TAG}${++seq}`, reporterId: u.id, targetSteamId: target, reason: "wall_hacking", ...data } as never });
const page = { skip: 0, take: 100 };

beforeAll(async () => {
  const mk = (n: number, role: User["role"] = "USER") => db.user.create({ data: { steamId: sid(n), personaName: `safety-test-${n}`, role } });
  await db.user.deleteMany({ where: { steamId: { startsWith: "765611980000172" } } });
  [support, peer, reporter] = await Promise.all([mk(1, "SUPPORT"), mk(2, "SUPPORT"), mk(3)]);
  for (let i = 10; i < 15; i++) extra.push(await mk(i));
  actor = { id: support.id, role: support.role, log: (a) => audit({ ...a, actorId: support.id, actorRole: support.role }) };
});

afterAll(async () => {
  await db.abuseReport.deleteMany({ where: { id: { in: abuseIds } } });
  await db.job.deleteMany({ where: { idempotencyKey: { startsWith: "manual:watchlist.poll:2001-" } } });
  await db.user.deleteMany({ where: { id: { in: [support, peer, reporter, ...extra].filter(Boolean).map((u) => u.id) } } }); // cascades to cases
  await db.$disconnect();
});

describe("evidence access", () => {
  it("never exposes evidence in metadata or lists, and reveal writes an audit row with the reason", async () => {
    const c = await mkCase(reporter, sid(50), { evidenceEnc: encrypt(SECRET), evidenceItemsEnc: encrypt(JSON.stringify([{ note: `item ${TAG}` }])), evidenceExpiresAt: new Date(Date.now() + 86400_000) });
    const meta = await getCaseMeta(c.id);
    expect(meta).toMatchObject({ hasEvidence: true, evidenceExpired: false });
    expect(JSON.stringify(meta)).not.toContain(TAG + ":");
    expect(meta).not.toHaveProperty("evidenceEnc");
    const { rows } = await listCases({ reporterId: reporter.id }, page);
    expect(rows.find((r) => r.id === c.id)).toMatchObject({ hasEvidence: true });
    expect(JSON.stringify(rows)).not.toContain("evidenceEnc");

    const where = { action: "case.evidence_view", subjectType: "Case", subjectId: c.id };
    await expect(revealEvidence(c.id, actor, "")).rejects.toMatchObject({ code: "reason_required" });
    await expect(revealEvidence(c.id, actor, "abc")).rejects.toMatchObject({ code: "reason_required" });
    expect(await db.auditLog.count({ where })).toBe(0);

    const r = await revealEvidence(c.id, actor, "abuse complaint AR-1 review");
    expect(r.evidence).toBe(SECRET);
    expect(r.items).toContain(`item ${TAG}`);
    const rowsA = await db.auditLog.findMany({ where });
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]).toMatchObject({ actorId: support.id, actorRole: "SUPPORT", reason: "abuse complaint AR-1 review" });
    // The audit trail records the access, never the content.
    expect(JSON.stringify(rowsA[0])).not.toContain("demo tick");

    await revealEvidence(c.id, actor, "second look for the same complaint");
    expect(await db.auditLog.count({ where })).toBe(2);
  });

  it("does not reveal if the audit record cannot be written", async () => {
    const c = await mkCase(reporter, sid(51), { evidenceEnc: encrypt(SECRET) });
    const broken: Actor = { ...actor, log: async () => { throw new Error("audit down"); } };
    await expect(revealEvidence(c.id, broken, "valid reason here")).rejects.toThrow("audit down");
  });

  it("refuses when there is no evidence or it is past retention", async () => {
    const none = await mkCase(reporter, sid(52));
    await expect(revealEvidence(none.id, actor, "valid reason here")).rejects.toMatchObject({ status: 404 });
    const old = await mkCase(reporter, sid(53), { evidenceEnc: encrypt(SECRET), evidenceExpiresAt: new Date(Date.now() - 1000) });
    await expect(revealEvidence(old.id, actor, "valid reason here")).rejects.toMatchObject({ status: 410 });
    await expect(revealEvidence("nope", actor, "valid reason here")).rejects.toMatchObject({ status: 404 });
    expect(await db.auditLog.count({ where: { action: "case.evidence_view", subjectId: { in: [none.id, old.id] } } })).toBe(0);
  });
});

describe("case moderation", () => {
  it("removing abusive content erases the evidence and hides the case from its reporter; restore brings back metadata only", async () => {
    const c = await mkCase(reporter, sid(60), { evidenceEnc: encrypt(SECRET), evidenceItemsEnc: encrypt("[]"), evidenceExpiresAt: new Date(Date.now() + 86400_000) });
    expect((await getOwnCase(reporter, c.publicId)).id).toBe(c.id);
    await expect(moderateCase(c.id, "remove", actor, "")).rejects.toMatchObject({ code: "reason_required" });

    await moderateCase(c.id, "remove", actor, "contains doxxing of a third party");
    const row = await db.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.evidenceEnc).toBeNull();
    expect(row.evidenceItemsEnc).toBeNull();
    expect(row.removedAt).not.toBeNull();
    expect(row.removedReason).toBe("contains doxxing of a third party");
    await expect(getOwnCase(reporter, c.publicId)).rejects.toMatchObject({ status: 404 });
    await expect(revealEvidence(c.id, actor, "check after removal")).rejects.toMatchObject({ status: 404 });
    await expect(moderateCase(c.id, "remove", actor, "second removal")).rejects.toMatchObject({ status: 409 });

    const log = await db.auditLog.findFirstOrThrow({ where: { action: "case.remove", subjectId: c.id } });
    expect(log.before).toMatchObject({ removedAt: null, contentStored: true });
    expect(log.after).toMatchObject({ contentStored: false });
    expect(log.reason).toBe("contains doxxing of a third party");

    await moderateCase(c.id, "restore", actor, "removed in error, appeal upheld");
    const back = await getOwnCase(reporter, c.publicId);
    expect(back.removedAt).toBeNull();
    expect(back.evidenceEnc).toBeNull(); // erased content does not come back
  });

  it("archives and unarchives to the right status", async () => {
    const c = await mkCase(reporter, sid(61), { status: "USER_MARKED_SUBMITTED", submittedMarkedAt: new Date() });
    expect((await moderateCase(c.id, "archive", actor, "stale duplicate")).status).toBe("ARCHIVED");
    await expect(moderateCase(c.id, "archive", actor, "stale duplicate")).rejects.toMatchObject({ status: 409 });
    const u = await moderateCase(c.id, "unarchive", actor, "archived by mistake");
    expect(u.status).toBe("USER_MARKED_SUBMITTED");
    expect(u.archivedAt).toBeNull();
  });

  it("restricts and flags the reporter with an audit trail, but not a peer of equal role", async () => {
    const c = await mkCase(reporter, sid(62));
    await setReporterRestriction(c.id, true, actor, "repeated bad-faith cases");
    expect((await db.user.findUniqueOrThrow({ where: { id: reporter.id } })).restrictReporting).toBe(true);
    await expect(setReporterRestriction(c.id, true, actor, "repeated bad-faith cases")).rejects.toMatchObject({ status: 409 });
    await addReporterRiskFlag(c.id, "report_abuse", actor, "repeated bad-faith cases");
    await expect(addReporterRiskFlag(c.id, "not_a_flag", actor, "repeated bad-faith cases")).rejects.toMatchObject({ status: 400 });
    expect((await db.user.findUniqueOrThrow({ where: { id: reporter.id } })).riskFlags).toContain("report_abuse");
    await setReporterRestriction(c.id, false, actor, "appeal upheld by support");
    expect((await db.user.findUniqueOrThrow({ where: { id: reporter.id } })).restrictReporting).toBe(false);
    const actions = (await db.auditLog.findMany({ where: { subjectType: "User", subjectId: reporter.id, actorId: support.id } })).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["user.restrict_reporting", "user.risk_flag_add", "user.unrestrict_reporting"]));

    const staffCase = await mkCase(peer, sid(63));
    await expect(setReporterRestriction(staffCase.id, true, actor, "should not be allowed")).rejects.toMatchObject({ status: 403 });
    await expect(addReporterRiskFlag(staffCase.id, "report_abuse", actor, "should not be allowed")).rejects.toMatchObject({ status: 403 });
  });
});

describe("signals and filters", () => {
  it("counts distinct reporters per target and cases per reporter, and filters by them", async () => {
    const target = sid(70);
    const base = Date.now() - 3600_000;
    const made = [];
    for (let i = 0; i < SIGNAL_THRESHOLDS.targetReporters24h; i++) made.push(await mkCase(extra[i], target, { createdAt: new Date(base + i * 1000) }));
    // Two cases by the same reporter count once.
    made.push(await mkCase(extra[0], target, { createdAt: new Date(base + 60_000) }));
    const quiet = await mkCase(extra[4], sid(71), { enhanced: true, createdAt: new Date(base) });

    const all = await listCases({ targetSteamId: target }, page);
    expect(all.total).toBe(made.length);
    const byId = new Map(all.rows.map((r) => [r.id, r]));
    expect(byId.get(made[0].id)!.signals).toMatchObject({ targetReporters24h: 1, flagged: false });
    expect(byId.get(made[2].id)!.signals).toMatchObject({ targetReporters24h: 3, targetReporters7d: 3, flagged: true });
    expect(byId.get(made[3].id)!.signals).toMatchObject({ targetReporters24h: 3, reporter24h: 2, flagged: true });

    const flagged = await listCases({ targetSteamId: target, signals: true }, page);
    expect(flagged.rows.map((r) => r.id).sort()).toEqual([made[2].id, made[3].id].sort());
    expect(flagged.total).toBe(2);
    expect((await listCases({ targetSteamId: sid(71), signals: true }, page)).total).toBe(0);
    expect((await listCases({ reporterId: extra[4].id, enhanced: true }, page)).rows.map((r) => r.id)).toEqual([quiet.id]);
    expect((await listCases({ reporterId: extra[4].id, enhanced: false }, page)).total).toBe(0);
    expect((await listCases({ reporterId: extra[4].id, removed: true }, page)).total).toBe(0);
    expect((await listCases({ reporterId: extra[4].id, status: "ARCHIVED" }, page)).total).toBe(0);
    expect((await listCases({ targetSteamId: target }, { skip: 1, take: 2 })).rows).toHaveLength(2);
    const k = await caseKpis();
    expect(k.flagged).toBeGreaterThanOrEqual(2);
    expect(k.total).toBeGreaterThanOrEqual(k.prepared);
  });
});

describe("abuse reports", () => {
  it("resolves with a note, links references, and reopens", async () => {
    const c = await mkCase(reporter, sid(80));
    const r = await db.abuseReport.create({ data: { subjectType: "case_misuse", subjectRef: `case ${c.publicId.toLowerCase()} about ${reporter.steamId}`, message: `synthetic complaint ${TAG} long enough`, contactEmail: "complainant@example.test" } });
    abuseIds.push(r.id);
    const list = await listAbuse({ status: "OPEN", type: "case_misuse" }, page);
    expect(list.rows.some((x) => x.id === r.id)).toBe(true);
    expect(JSON.stringify(list.rows)).not.toContain("example.test");
    expect(JSON.stringify(list.rows)).not.toContain(TAG + " long");

    const links = await abuseLinks(r.subjectRef);
    expect(links.cases.map((x) => x.id)).toEqual([c.id]);
    expect(links.users.map((x) => x.id)).toEqual([reporter.id]);
    expect(await abuseLinks("nothing useful")).toMatchObject({ cases: [], users: [], steamIds: [] });

    await expect(resolveAbuse(r.id, actor, { status: "RESOLVED", resolution: "ok" })).rejects.toMatchObject({ status: 400 });
    const done = await resolveAbuse(r.id, actor, { status: "RESOLVED", resolution: "Case removed and reporter restricted." });
    expect(done).toMatchObject({ status: "RESOLVED", resolvedById: support.id, resolution: "Case removed and reporter restricted." });
    await expect(resolveAbuse(r.id, actor, { status: "DISMISSED", resolution: "changed my mind" })).rejects.toMatchObject({ status: 409 });
    const re = await resolveAbuse(r.id, actor, { status: "OPEN", resolution: "new information arrived" });
    expect(re).toMatchObject({ status: "OPEN", resolvedAt: null });
    expect(await db.auditLog.count({ where: { subjectType: "AbuseReport", subjectId: r.id } })).toBe(2);
  });
});

describe("monitoring snapshot", () => {
  it("reads every block (null would mean unavailable) and counts watch items by source", async () => {
    const before = await monitoringSnapshot();
    await db.watchlistItem.create({ data: { userId: reporter.id, targetSteamId: sid(90), source: "free" } });
    await db.watchlistItem.create({ data: { userId: reporter.id, targetSteamId: sid(91), source: "enhanced", lastCheckedAt: new Date() } });
    const obs = await db.banObservation.create({ data: { steamId: sid(90), bans: { vac: 1, game: 0, community: false, economy: "none" }, changes: { vac: { from: 0, to: 1 } } } });
    const fail = await db.notification.create({ data: { userId: reporter.id, type: "ban_change", channel: "email", subject: "s", body: "b", status: "FAILED", error: "synthetic failure" } });
    const s = await monitoringSnapshot();
    await db.banObservation.delete({ where: { id: obs.id } });
    for (const k of ["items", "overdue", "neverChecked", "jobs", "observations", "observations24h", "notifications", "notifications7d", "failed", "heartbeat", "settings"] as const) expect(s[k], k).not.toBeNull();
    expect(s.items!.free - before.items!.free).toBeGreaterThanOrEqual(1);
    expect(s.items!.enhanced - before.items!.enhanced).toBeGreaterThanOrEqual(1);
    expect(s.overdue! - before.overdue!).toBeGreaterThanOrEqual(1); // the never-checked item is due
    expect(s.observations!.some((o) => o.id === obs.id)).toBe(true);
    expect(s.failed!.find((n) => n.id === fail.id)).toMatchObject({ error: "synthetic failure", channel: "email" });
    expect(JSON.stringify(s.failed)).not.toContain('"body"');
    expect(s.notifications!.find((n) => n.channel === "email" && n.status === "FAILED")!.count).toBeGreaterThanOrEqual(1);
  });
});

describe("manual poll", () => {
  it("enqueues once per minute", async () => {
    const t = new Date(`2001-07-01T10:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}:05Z`);
    await db.job.deleteMany({ where: { idempotencyKey: { startsWith: "manual:watchlist.poll:2001-" } } });
    const a = await requestPoll(actor, t);
    expect(a.queued).toBe(true);
    const b = await requestPoll(actor, new Date(t.getTime() + 20_000));
    expect(b).toMatchObject({ queued: false, jobId: null, key: a.key });
    expect(await db.job.count({ where: { idempotencyKey: a.key, type: "watchlist.poll" } })).toBe(1);
  });
});
