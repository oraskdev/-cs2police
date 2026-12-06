import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";

// These tests never talk to Steam or an email provider: provider keys are removed so every
// network-backed lookup takes its honest "unavailable"/"skipped" path.
delete process.env.STEAM_API_KEY;
delete process.env.RESEND_API_KEY;

import { db } from "@/lib/db";
import { decrypt, encrypt, sha256 } from "@/lib/crypto";
import { HttpError } from "@/lib/session";
import {
  browserFromUa, createSavedConfig, deleteAccount, deleteSavedConfig, exportUserData, listSavedConfigs, listSessions, markNotificationsRead,
  readPrefs, requestEmailVerification, revokeSession, setPrefs, verifyEmailToken, SAVED_CONFIG_MAX,
} from "@/lib/account";
import { accountAge, buildCaseSummary, buildEnhancedReport, parseCs2Playtime, parseSteamLevel, readEvidenceItems, saveEvidenceItems, type EvidenceItem } from "@/lib/enhanced";

// Synthetic accounts only.
const SID = { a: "76561198000020001", b: "76561198000020002", owner: "76561198000020003", restricted: "76561198000020004", target: "76561198000020050", targetB: "76561198000020051" };
const ALL_USER_IDS = Object.values(SID).slice(0, 4);
const NOTE_A = "Round 7: tracked through smoke on B site (alpha-secret-note)";
const NOTE_B = "Bravo private note that must never leak (bravo-secret-note)";

let A: User, B: User, OWNER: User, RESTRICTED: User;
let caseA = "", caseAPlain = "", caseB = "";

async function cleanup() {
  const users = await db.user.findMany({ where: { OR: [{ steamId: { in: [...ALL_USER_IDS, "76561198000020009"] } }, { personaName: { startsWith: "acct-test-" } }, { steamId: { startsWith: "deleted:" }, orders: { some: { publicId: { startsWith: "ORD-ACCTTEST" } } } }] }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await db.entitlement.deleteMany({ where: { userId: { in: ids } } });
    await db.order.deleteMany({ where: { userId: { in: ids } } });
    await db.ticket.deleteMany({ where: { OR: [{ userId: { in: ids } }, { subject: { startsWith: "acct-test " } }] } });
    await db.emailVerification.deleteMany({ where: { userId: { in: ids } } });
    await db.pageView.deleteMany({ where: { path: "/acct-test" } });
    await db.rateLimit.deleteMany({ where: { OR: ids.map((id) => ({ key: { endsWith: id } })) } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.ticket.deleteMany({ where: { subject: { startsWith: "acct-test " } } });
  await db.banObservation.deleteMany({ where: { steamId: { in: [SID.target, SID.targetB] } } });
  await db.steamProfileCache.deleteMany({ where: { steamId: { in: [SID.target, SID.targetB] } } });
}

const mkUser = (steamId: string, name: string, extra: Partial<User> = {}) =>
  db.user.create({ data: { steamId, personaName: `acct-test-${name}`, profileUrl: `https://steamcommunity.com/profiles/${steamId}`, ...(extra as object) } });

beforeAll(async () => {
  await cleanup();
  A = await mkUser(SID.a, "alpha", { email: "alpha@example.test", emailVerifiedAt: new Date(), totpSecretEnc: encrypt("TOTP-SECRET-ALPHA") });
  B = await mkUser(SID.b, "bravo");
  OWNER = await mkUser(SID.owner, "owner", { role: "OWNER" });
  RESTRICTED = await mkUser(SID.restricted, "restricted", { restrictReporting: true });

  const future = new Date(Date.now() + 30 * 86400_000);
  const ca = await db.case.create({ data: { publicId: "CSP-ACCTTESTA1", reporterId: A.id, targetSteamId: SID.target, targetName: "Target One", reason: "aim_hacking", matchContext: "Premier, Mirage, 2 Dec", evidenceEnc: encrypt(NOTE_A), evidenceExpiresAt: future, enhanced: true } });
  const cap = await db.case.create({ data: { publicId: "CSP-ACCTTESTA2", reporterId: A.id, targetSteamId: SID.targetB, targetName: "Target Two", reason: "griefing" } });
  const cb = await db.case.create({ data: { publicId: "CSP-ACCTTESTB1", reporterId: B.id, targetSteamId: SID.target, targetName: "Target One", reason: "wall_hacking", evidenceEnc: encrypt(NOTE_B), evidenceExpiresAt: future, enhanced: true } });
  caseA = ca.publicId; caseAPlain = cap.publicId; caseB = cb.publicId;

  await db.watchlistItem.create({ data: { userId: A.id, targetSteamId: SID.target, targetName: "Target One", source: "enhanced", expiresAt: future } });
  await db.watchlistItem.create({ data: { userId: B.id, targetSteamId: SID.targetB, targetName: "Bravo watch" } });
  const order = await db.order.create({ data: { publicId: "ORD-ACCTTESTA1", userId: A.id, product: "enhanced_report", caseId: ca.id, priceUsdCents: 299, status: "CONFIRMED", payCurrency: "ltc", confirmedAt: new Date() } });
  await db.order.create({ data: { publicId: "ORD-ACCTTESTB1", userId: B.id, product: "enhanced_report", caseId: cb.id, priceUsdCents: 299, status: "WAITING", payCurrency: "btc" } });
  await db.entitlement.create({ data: { userId: A.id, product: "enhanced_report", source: "ORDER", orderId: order.id, caseId: ca.id } });
  await db.notification.create({ data: { userId: A.id, type: "order_confirmed", subject: "alpha notification", body: "body", status: "SENT" } });
  await db.notification.create({ data: { userId: B.id, type: "ban_change", subject: "bravo notification", body: "bravo body", status: "SENT" } });
  await db.ticket.create({ data: { publicId: "T-ACCTTSTA", userId: A.id, email: "alpha@example.test", subject: "acct-test alpha ticket", messages: { create: [{ authorId: A.id, body: "alpha ticket message" }, { fromStaff: true, body: "staff reply to alpha" }] } } });
  await db.ticket.create({ data: { publicId: "T-ACCTTSTB", userId: B.id, subject: "acct-test bravo ticket", messages: { create: { authorId: B.id, body: "bravo ticket message" } } } });
  await db.session.create({ data: { tokenHash: sha256("acct-test-session-a1"), userId: A.id, expiresAt: future, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", ipHash: "iphash-alpha-secret" } });
  await db.session.create({ data: { tokenHash: sha256("acct-test-session-a2"), userId: A.id, expiresAt: future, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15" } });
  await db.session.create({ data: { tokenHash: sha256("acct-test-session-b1"), userId: B.id, expiresAt: future, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0" } });
  await db.pageView.create({ data: { path: "/acct-test", visitorHash: "acct-test", userId: A.id } });
  await db.banObservation.create({ data: { steamId: SID.target, bans: { vac: 1, game: 0, community: false, economy: "none" }, changes: { vac: { from: 0, to: 1 } } } });
});

afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

const status = async (p: Promise<unknown>) => p.then(() => 0, (e) => (e instanceof HttpError ? e.status : -1));

describe("exportUserData", () => {
  it("contains the user's own cases with decrypted notes and nothing from another user", async () => {
    await createSavedConfig(A.id, { tool: "edpi-calculator", name: "alpha config", data: { dpi: 800, sens: 1.2 } });
    await createSavedConfig(B.id, { tool: "edpi-calculator", name: "bravo config", data: { dpi: 1600 } });
    await saveEvidenceItems(A, caseA, [{ round: 7, time: "1:12", category: "walls", description: "alpha organised entry" }]);

    const data = await exportUserData(A.id);
    const text = JSON.stringify(data);

    expect(data.profile.steamId).toBe(SID.a);
    expect(data.profile.email).toBe("alpha@example.test");
    expect(data.cases.map((c) => c.publicId).sort()).toEqual([caseA, caseAPlain].sort());
    const own = data.cases.find((c) => c.publicId === caseA)!;
    expect(own.notes).toBe(NOTE_A);
    expect(own.evidenceItems).toEqual([{ round: 7, time: "1:12", category: "walls", description: "alpha organised entry" }]);
    expect(data.watchlist.map((w) => w.targetSteamId)).toEqual([SID.target]);
    expect(data.orders.map((o) => o.publicId)).toEqual(["ORD-ACCTTESTA1"]);
    expect(data.orders[0].case).toBe(caseA);
    expect(data.entitlements).toHaveLength(1);
    expect(data.notifications.map((n) => n.subject)).toEqual(["alpha notification"]);
    expect(data.tickets).toHaveLength(1);
    expect(data.tickets[0].messages.map((m) => m.body)).toEqual(["alpha ticket message", "staff reply to alpha"]);
    expect(data.savedConfigs.map((c) => c.name)).toEqual(["alpha config"]);
    expect(data.sessions).toHaveLength(2);
    expect(data.usage.pageViews.map((p) => p.path)).toContain("/acct-test");

    // Nothing that belongs to user B.
    for (const leak of [SID.b, B.id, caseB, NOTE_B, "bravo-secret-note", "bravo notification", "bravo ticket message", "bravo config", "ORD-ACCTTESTB1", "Bravo watch"]) expect(text).not.toContain(leak);
    // Never secrets.
    for (const secret of ["TOTP-SECRET-ALPHA", A.totpSecretEnc!, sha256("acct-test-session-a1"), "iphash-alpha-secret", "tokenHash", "totpSecretEnc", "ipHash"]) expect(text).not.toContain(secret);
    expect(data.profile.twoFactorEnabled).toBe(false);
  });

  it("rejects an unknown account", async () => {
    expect(await status(exportUserData("does-not-exist"))).toBe(404);
  });
});

describe("saved configs", () => {
  it("enforces ownership: user B cannot delete user A's config", async () => {
    const mine = await createSavedConfig(A.id, { tool: "cs2-crosshair-generator", name: "alpha crosshair", data: { size: 2 } });
    expect(await status(deleteSavedConfig(B.id, mine.id))).toBe(404);
    expect((await listSavedConfigs(A.id)).some((c) => c.id === mine.id)).toBe(true);
    expect((await listSavedConfigs(B.id)).some((c) => c.id === mine.id)).toBe(false);
    await deleteSavedConfig(A.id, mine.id);
    expect((await listSavedConfigs(A.id)).some((c) => c.id === mine.id)).toBe(false);
    expect(await status(deleteSavedConfig(A.id, mine.id))).toBe(404);
  });

  it("validates the tool slug, the name length and the 8 KB size limit", async () => {
    expect(await status(createSavedConfig(A.id, { tool: "../etc/passwd", name: "x", data: {} }))).toBe(400);
    expect(await status(createSavedConfig(A.id, { tool: "Edpi Calculator", name: "x", data: {} }))).toBe(400);
    expect(await status(createSavedConfig(A.id, { tool: "edpi-calculator", name: "n".repeat(61), data: {} }))).toBe(400);
    expect(await status(createSavedConfig(A.id, { tool: "edpi-calculator", name: "big", data: { blob: "x".repeat(8200) } }))).toBe(413);
    const ok = await createSavedConfig(A.id, { tool: "edpi-calculator", name: "n".repeat(60), data: { blob: "x".repeat(4000) } });
    await deleteSavedConfig(A.id, ok.id);
  });

  it(`caps saved configs at ${SAVED_CONFIG_MAX} per user`, async () => {
    const u = await mkUser("76561198000020009", "capped");
    try {
      await db.savedConfig.createMany({ data: Array.from({ length: SAVED_CONFIG_MAX }, (_, i) => ({ userId: u.id, tool: "edpi-calculator", name: `c${i}`, data: {} })) });
      expect(await status(createSavedConfig(u.id, { tool: "edpi-calculator", name: "one too many", data: {} }))).toBe(409);
      expect(await db.savedConfig.count({ where: { userId: u.id } })).toBe(SAVED_CONFIG_MAX);
    } finally {
      await db.user.delete({ where: { id: u.id } });
    }
  });
});

describe("evidence organiser", () => {
  const items: EvidenceItem[] = [
    { round: 3, time: "48213", category: "aim", description: "Snaps to a player behind the door (evidence-marker-one)" },
    { round: null, time: "", category: "other", description: "General note without a round" },
  ];

  it("round-trips encrypted and sets a retention deadline", async () => {
    await db.case.update({ where: { publicId: caseA }, data: { evidenceExpiresAt: null, evidenceItemsEnc: null } });
    const saved = await saveEvidenceItems(A, caseA, items);
    expect(saved.items).toEqual(items);
    expect(saved.evidenceExpiresAt).not.toBeNull();
    const days = (new Date(saved.evidenceExpiresAt!).getTime() - Date.now()) / 86400_000;
    expect(days).toBeGreaterThan(89); expect(days).toBeLessThan(91);

    const row = await db.case.findUniqueOrThrow({ where: { publicId: caseA } });
    expect(row.evidenceItemsEnc).toMatch(/^v1\./);
    expect(row.evidenceItemsEnc).not.toContain("evidence-marker-one");
    expect(JSON.parse(decrypt(row.evidenceItemsEnc!))).toEqual(items);
    expect(readEvidenceItems(row)).toEqual(items);

    // An existing future deadline is honoured, not extended.
    const again = await saveEvidenceItems(A, caseA, items.slice(0, 1));
    expect(again.evidenceExpiresAt).toBe(saved.evidenceExpiresAt);
  });

  it("treats entries past the retention deadline as removed", async () => {
    const row = await db.case.findUniqueOrThrow({ where: { publicId: caseA } });
    expect(readEvidenceItems({ evidenceItemsEnc: row.evidenceItemsEnc, evidenceExpiresAt: new Date(Date.now() - 1000) })).toEqual([]);
  });

  it("is rejected for non-enhanced cases and for other users' cases", async () => {
    expect(await status(saveEvidenceItems(A, caseAPlain, items))).toBe(403);
    expect((await db.case.findUniqueOrThrow({ where: { publicId: caseAPlain } })).evidenceItemsEnc).toBeNull();
    expect(await status(saveEvidenceItems(B, caseA, items))).toBe(404);
    expect(await status(saveEvidenceItems(A, caseB, items))).toBe(404);
  });

  it("validates entries: limits, time format and category", async () => {
    const one = items[0];
    expect(await status(saveEvidenceItems(A, caseA, Array.from({ length: 51 }, () => one)))).toBe(400);
    expect(await status(saveEvidenceItems(A, caseA, [{ ...one, description: "d".repeat(301) }]))).toBe(400);
    expect(await status(saveEvidenceItems(A, caseA, [{ ...one, time: "1:75" }]))).toBe(400);
    expect(await status(saveEvidenceItems(A, caseA, [{ ...one, round: 0 }]))).toBe(400);
    expect(await status(saveEvidenceItems(A, caseA, [{ ...one, category: "guilty" }]))).toBe(400);
    expect(await status(saveEvidenceItems(A, caseA, [{ ...one, extra: "x" }]))).toBe(400);
    expect((await saveEvidenceItems(A, caseA, Array.from({ length: 50 }, () => one))).items).toHaveLength(50);
    await saveEvidenceItems(A, caseA, items);
  });
});

describe("enhanced report and case summary", () => {
  it("never guesses: without Steam data every datum is unavailable, and stored ban observations are included", async () => {
    const r = await buildEnhancedReport(SID.target);
    expect(r.profile.summary).toBeNull();
    expect(r.visibility).toBe("unknown");
    expect(r.accountAge.state).toBe("unavailable");
    expect(r.steamLevel.state).toBe("unavailable");
    expect(r.cs2Playtime.state).toBe("unavailable");
    expect(r.formats.steamId3).toBe("[U:1:39754322]");
    expect(r.banHistory).toHaveLength(1);
    expect(r.banHistory[0].changes).toEqual({ vac: { from: 0, to: 1 } });
    expect(r.disclaimer).toMatch(/None of it indicates cheating/);
  });

  it("uses official endpoints and reports private data as not shared", async () => {
    const calls: string[] = [];
    const profile = { steamId: SID.target, fetchedAt: new Date().toISOString(), fromCache: false, unavailable: null, bans: null, summary: { steamId: SID.target, personaName: "Target One", profileUrl: "", avatar: null, visibility: 3, timeCreated: Math.floor(Date.UTC(2020, 0, 15) / 1000), countryCode: null } };
    const r = await buildEnhancedReport(SID.target, {
      profile, now: new Date(Date.UTC(2026, 11, 6)),
      fetcher: async (path, params) => {
        calls.push(path);
        expect(params.steamid).toBe(SID.target);
        if (path.includes("GetSteamLevel")) return { response: { player_level: 42 } };
        expect(params["appids_filter[0]"]).toBe("730");
        expect(params.include_played_free_games).toBe("1");
        return { response: {} }; // game details private
      },
    });
    expect(calls.sort()).toEqual(["/IPlayerService/GetOwnedGames/v1/", "/IPlayerService/GetSteamLevel/v1/"]);
    expect(r.steamLevel).toEqual({ state: "ok", value: 42 });
    expect(r.cs2Playtime).toEqual({ state: "not_shared" });
    expect(r.visibility).toBe("public");
    expect(r.accountAge).toMatchObject({ state: "ok", value: { years: 6, days: 325 } });
  });

  it("parses Steam responses without inventing values", () => {
    expect(parseSteamLevel({ response: {} })).toEqual({ state: "not_shared" });
    expect(parseSteamLevel(null)).toEqual({ state: "unavailable" });
    expect(parseCs2Playtime({ response: { game_count: 1, games: [{ appid: 730, playtime_forever: 6000, playtime_2weeks: 90 }] } })).toEqual({ state: "ok", value: { listed: true, totalMinutes: 6000, twoWeeksMinutes: 90 } });
    expect(parseCs2Playtime({ response: { game_count: 0 } })).toEqual({ state: "ok", value: { listed: false, totalMinutes: 0, twoWeeksMinutes: 0 } });
    expect(parseCs2Playtime({})).toEqual({ state: "unavailable" });
    expect(accountAge(Math.floor(Date.UTC(2024, 1, 29) / 1000), new Date(Date.UTC(2025, 1, 28)))).toMatchObject({ years: 0, totalDays: 365 });
  });

  it("includes the case id, the owner's content and the disclaimers — and never another user's data", async () => {
    const { filename, markdown } = await buildCaseSummary(A, caseA);
    expect(filename).toBe(`CS2Police-case-${caseA}.md`);
    expect(markdown).toContain(caseA);
    expect(markdown).toContain(SID.target);
    expect(markdown).toContain("Target One");
    expect(markdown).toContain("Aim hacking");
    expect(markdown).toContain("Premier, Mirage, 2 Dec");
    expect(markdown).toContain(NOTE_A);
    expect(markdown).toContain("evidence-marker-one");
    expect(markdown).toContain("- Steam level: Unavailable");
    expect(markdown).toContain("## How to submit the report yourself");
    expect(markdown).toContain("## Disclaimers");
    expect(markdown).toMatch(/None of it indicates cheating/);
    expect(markdown).toMatch(/not affiliated with, endorsed by or connected to Valve/);
    expect(markdown).toMatch(/does not increase the chance of a ban/);
    expect(markdown).toContain("vac 0 → 1");
    for (const leak of [NOTE_B, "bravo-secret-note", caseB, SID.b, B.id, SID.a, "alpha@example.test"]) expect(markdown).not.toContain(leak);
  });

  it("is only available to the owner of an enhanced case", async () => {
    expect(await status(buildCaseSummary(B, caseA))).toBe(404);
    expect(await status(buildCaseSummary(A, caseB))).toBe(404);
    expect(await status(buildCaseSummary(A, caseAPlain))).toBe(403);
    expect(await status(buildCaseSummary(A, "CSP-DOESNOTEXIST"))).toBe(404);
  });
});

describe("sessions, notifications, preferences and email", () => {
  it("lists only the user's sessions with a readable browser, and revokes with an ownership check", async () => {
    const mine = await listSessions(A.id);
    expect(mine).toHaveLength(2);
    expect(mine.map((s) => s.browser).sort()).toEqual(["Chrome on Windows", "Safari on macOS"]);
    expect(JSON.stringify(mine)).not.toContain("tokenHash");
    const bSession = (await listSessions(B.id))[0];
    expect(bSession.browser).toBe("Firefox on Linux");
    expect(await status(revokeSession(A.id, bSession.id))).toBe(404);
    expect(await listSessions(B.id)).toHaveLength(1);
    await revokeSession(B.id, bSession.id);
    expect(await listSessions(B.id)).toHaveLength(0);
    expect(browserFromUa(null)).toBe("Unknown browser");
  });

  it("marks only the user's own notifications as read", async () => {
    const bNote = await db.notification.findFirstOrThrow({ where: { userId: B.id } });
    expect(await markNotificationsRead(A.id, [bNote.id])).toBe(0);
    expect((await db.notification.findUniqueOrThrow({ where: { id: bNote.id } })).readAt).toBeNull();
    expect(await markNotificationsRead(A.id, "all")).toBe(1);
    expect((await db.notification.findUniqueOrThrow({ where: { id: bNote.id } })).readAt).toBeNull();
  });

  it("keeps notification preferences opt-in", async () => {
    expect(readPrefs({})).toEqual({ email: false, banChanges: false, productNotices: false });
    expect(readPrefs({ email: "yes", banChanges: 1 })).toEqual({ email: false, banChanges: false, productNotices: false });
    expect(await setPrefs(B.id, { email: true, banChanges: true, productNotices: false })).toEqual({ email: true, banChanges: true, productNotices: false });
    expect(readPrefs((await db.user.findUniqueOrThrow({ where: { id: B.id } })).notifyPrefs)).toEqual({ email: true, banChanges: true, productNotices: false });
  });

  it("does not save an address as verified when email delivery is not enabled", async () => {
    const r = await requestEmailVerification(B, "Bravo@Example.test");
    expect(r.status).toBe("SKIPPED");
    expect(r.message).toMatch(/not enabled yet/);
    const u = await db.user.findUniqueOrThrow({ where: { id: B.id } });
    expect(u.email).toBeNull();
    expect(u.emailVerifiedAt).toBeNull();
    expect(await db.emailVerification.count({ where: { userId: B.id } })).toBe(0);
    expect(await status(requestEmailVerification(B, "not-an-email"))).toBe(400);
  });

  it("verifies a hashed, single-use, expiring token", async () => {
    const future = new Date(Date.now() + 3600_000);
    await db.emailVerification.create({ data: { userId: B.id, email: "bravo@example.test", tokenHash: sha256("acct-test-token-valid-0123456789"), expiresAt: future } });
    await db.emailVerification.create({ data: { userId: B.id, email: "old@example.test", tokenHash: sha256("acct-test-token-expired-0123456789"), expiresAt: new Date(Date.now() - 1000) } });
    expect(await verifyEmailToken("acct-test-token-expired-0123456789")).toBeNull();
    expect(await verifyEmailToken("acct-test-token-unknown-0123456789")).toBeNull();
    expect(await verifyEmailToken("acct-test-token-valid-0123456789")).toBe(B.id);
    const u = await db.user.findUniqueOrThrow({ where: { id: B.id } });
    expect(u.email).toBe("bravo@example.test");
    expect(u.emailVerifiedAt).not.toBeNull();
    expect(await verifyEmailToken("acct-test-token-valid-0123456789")).toBeNull(); // single use
  });
});

describe("deleteAccount", () => {
  it("refuses to let an OWNER delete their own account, and says why", async () => {
    const err = await deleteAccount(OWNER.id).catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(403);
    expect(err.code).toBe("owner_cannot_delete");
    expect(err.message).toMatch(/must always have an owner/);
    expect((await db.user.findUniqueOrThrow({ where: { id: OWNER.id } })).state).toBe("ACTIVE");
  });

  it("removes private data, anonymises the user, revokes sessions and keeps orders", async () => {
    const r = await deleteAccount(A.id);
    expect(r.removed.cases).toBe(2);
    expect(r.removed.sessions).toBe(2);
    expect(r.steamIdRetained).toBe(false);

    const u = await db.user.findUniqueOrThrow({ where: { id: A.id } });
    expect(u.state).toBe("DELETED");
    expect(u.deletedAt).not.toBeNull();
    expect(u.personaName).toBe("Deleted user");
    expect(u.steamId).toBe(`deleted:${A.id}`);
    expect(u.steamId).not.toContain(SID.a);
    expect([u.email, u.emailVerifiedAt, u.avatarUrl, u.profileUrl, u.totpSecretEnc, u.totpEnabledAt, u.country, u.utmSource]).toEqual(Array(8).fill(null));
    expect(u.notifyPrefs).toEqual({});
    expect(u.role).toBe("USER");
    expect(await db.user.findUnique({ where: { steamId: SID.a } })).toBeNull();

    expect(await db.case.count({ where: { reporterId: A.id } })).toBe(0);
    expect(await db.watchlistItem.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.savedConfig.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.notification.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: A.id, revokedAt: null } })).toBe(0);
    expect(await db.session.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.emailVerification.count({ where: { userId: A.id } })).toBe(0);
    expect(await db.pageView.count({ where: { userId: A.id } })).toBe(0);

    // Orders are kept for accounting; the entitlement is revoked.
    const orders = await db.order.findMany({ where: { userId: A.id } });
    expect(orders.map((o) => o.publicId)).toEqual(["ORD-ACCTTESTA1"]);
    expect(orders[0].status).toBe("CONFIRMED");
    expect((await db.entitlement.findFirstOrThrow({ where: { userId: A.id } })).revokedAt).not.toBeNull();

    // Support tickets are detached from the account.
    const t = await db.ticket.findUniqueOrThrow({ where: { publicId: "T-ACCTTSTA" } });
    expect(t.userId).toBeNull();
    expect(t.email).toBeNull();

    // Another user's data is untouched.
    expect(await db.case.count({ where: { reporterId: B.id } })).toBe(1);
    expect(await db.watchlistItem.count({ where: { userId: B.id } })).toBe(1);
    expect((await db.user.findUniqueOrThrow({ where: { id: B.id } })).state).toBe("ACTIVE");

    // The deletion is audited without personal data, and cannot be repeated.
    const log = await db.auditLog.findFirst({ where: { action: "user.self_delete", subjectId: A.id } });
    expect(log).not.toBeNull();
    expect(JSON.stringify(log)).not.toContain("alpha@example.test");
    expect(await status(deleteAccount(A.id))).toBe(404);
    expect(await status(exportUserData(A.id).then((d) => { if (d.profile.state !== "DELETED" || d.cases.length) throw new Error("unexpected"); }))).toBe(0);
  });

  it("keeps the SteamID of a restricted account so the restriction cannot be evaded", async () => {
    const r = await deleteAccount(RESTRICTED.id);
    expect(r.steamIdRetained).toBe(true);
    const u = await db.user.findUniqueOrThrow({ where: { id: RESTRICTED.id } });
    expect(u.state).toBe("DELETED");
    expect(u.steamId).toBe(SID.restricted);
    expect(u.restrictReporting).toBe(true);
    expect(u.personaName).toBe("Deleted user");
  });
});
