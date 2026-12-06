import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
process.env.RESEND_API_KEY = ""; // never send real email from tests
process.env.ADMIN_BOOTSTRAP_EMAIL = "Owner@Example.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "synthetic-initial-pass-1";

import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { sha256 } from "@/lib/crypto";
import { changePassword, consumeRecoveryCode, ensureSuperAdmin, generateRecoveryCodes, hashPassword, loginWithPassword, requestPasswordReset, resetPassword, verifyPassword } from "@/lib/superadmin";
import { assignRole, deleteUser, suspendUser, resetTwoFactor, type Actor } from "@/lib/admin/users";
import { deleteAccount } from "@/lib/account";

async function wipe() {
  await db.$executeRawUnsafe(`ALTER TABLE "User" DISABLE TRIGGER user_protect_super_admin`);
  const ids = (await db.user.findMany({ where: { OR: [{ isSuperAdmin: true }, { steamId: "76561198000090001" }] }, select: { id: true } })).map((u) => u.id);
  await db.passwordReset.deleteMany({ where: { userId: { in: ids } } });
  await db.session.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$executeRawUnsafe(`ALTER TABLE "User" ENABLE TRIGGER user_protect_super_admin`);
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "pw" } } });
}
const rejects = async (p: Promise<unknown>, status: number, code?: string) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(HttpError);
  expect((e as HttpError).status).toBe(status);
  if (code) expect((e as HttpError).code).toBe(code);
};

describe("super-administrator", () => {
  beforeAll(wipe);
  afterAll(wipe);

  it("hashes with Argon2id", async () => {
    const h = await hashPassword("correct horse battery staple");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "correct horse battery staple")).toBe(true);
    expect(await verifyPassword(h, "wrong")).toBe(false);
    expect(await verifyPassword("not-a-hash", "x")).toBe(false);
  });

  it("is created once from the environment, as owner, and must change the initial password", async () => {
    const u = await ensureSuperAdmin();
    expect(u).toMatchObject({ email: "owner@example.test", role: "OWNER", isSuperAdmin: true, mustChangePassword: true });
    expect(u!.passwordHash).not.toContain("synthetic-initial-pass-1");
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "a-different-value-later";
    expect((await ensureSuperAdmin())!.id).toBe(u!.id);
    expect(await db.user.count({ where: { isSuperAdmin: true } })).toBe(1);
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "synthetic-initial-pass-1";
  });

  it("signs in only with the right email and password, with one indistinguishable error", async () => {
    await rejects(loginWithPassword("owner@example.test", "wrong-password"), 401, "bad_credentials");
    await rejects(loginWithPassword("nobody@example.test", "synthetic-initial-pass-1"), 401, "bad_credentials");
    expect((await loginWithPassword(" OWNER@example.test ", "synthetic-initial-pass-1")).isSuperAdmin).toBe(true);
  });

  it("enforces the password policy and ends other sessions on change", async () => {
    const u = (await ensureSuperAdmin())!;
    const s1 = await db.session.create({ data: { userId: u.id, tokenHash: "sa-keep", expiresAt: new Date(Date.now() + 3600_000) } });
    await db.session.create({ data: { userId: u.id, tokenHash: "sa-other", expiresAt: new Date(Date.now() + 3600_000) } });
    await rejects(changePassword(u, "wrong", "a-brand-new-passphrase"), 400, "bad_credentials");
    await rejects(changePassword(u, "synthetic-initial-pass-1", "short"), 400, "weak_password");
    await rejects(changePassword(u, "synthetic-initial-pass-1", "synthetic-initial-pass-1"), 400, "weak_password");
    await changePassword(u, "synthetic-initial-pass-1", "a-brand-new-passphrase", s1.id);
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.mustChangePassword).toBe(false);
    expect((await db.session.findUniqueOrThrow({ where: { tokenHash: "sa-other" } })).revokedAt).not.toBeNull();
    expect((await db.session.findUniqueOrThrow({ where: { tokenHash: "sa-keep" } })).revokedAt).toBeNull();
    await rejects(loginWithPassword("owner@example.test", "synthetic-initial-pass-1"), 401);
    expect((await loginWithPassword("owner@example.test", "a-brand-new-passphrase")).id).toBe(u.id);
  });

  it("resets the password with a single-use, expiring token and does not reveal whether an address exists", async () => {
    const u = (await ensureSuperAdmin())!;
    await expect(requestPasswordReset("nobody@example.test")).resolves.toBeUndefined();
    expect(await db.passwordReset.count({ where: { userId: u.id } })).toBe(0);
    await requestPasswordReset("owner@example.test");
    expect(await db.passwordReset.count({ where: { userId: u.id, usedAt: null } })).toBe(1);
    await rejects(resetPassword("x".repeat(43), "another-long-passphrase"), 400, "bad_token");
    const token = "t".repeat(43);
    await db.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60_000) } });
    await resetPassword(token, "another-long-passphrase");
    await rejects(resetPassword(token, "yet-another-passphrase"), 400, "bad_token");
    expect(await db.passwordReset.count({ where: { userId: u.id, usedAt: null } })).toBe(0);
    expect((await loginWithPassword("owner@example.test", "another-long-passphrase")).id).toBe(u.id);
    const old = "e".repeat(43);
    await db.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(old), expiresAt: new Date(Date.now() - 1000) } });
    await rejects(resetPassword(old, "yet-another-passphrase"), 400, "bad_token");
  });

  it("recovery codes work once each", async () => {
    const u = (await ensureSuperAdmin())!;
    const codes = await generateRecoveryCodes(u.id);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    const stored = (await db.user.findUniqueOrThrow({ where: { id: u.id } })).recoveryCodeHashes;
    expect(stored.some((h) => codes.includes(h))).toBe(false);
    expect(await consumeRecoveryCode(u.id, codes[0].toLowerCase().replace("-", ""))).toBe(true);
    expect(await consumeRecoveryCode(u.id, codes[0])).toBe(false);
    expect(await consumeRecoveryCode(u.id, "AAAAA-AAAAA")).toBe(false);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).recoveryCodeHashes).toHaveLength(9);
  });

  it("cannot be suspended, demoted, deleted or have 2FA reset, by code or directly in the database", async () => {
    const u = (await ensureSuperAdmin())!;
    const other = await db.user.create({ data: { steamId: "76561198000090001", personaName: "Synthetic second owner", role: "OWNER" } });
    const actor: Actor = { id: other.id, role: "OWNER", ipHash: "t" };
    await rejects(suspendUser(actor, u.id, "synthetic test reason"), 403);
    await rejects(assignRole(actor, u.id, "ADMIN", "synthetic test reason"), 403);
    await rejects(deleteUser(actor, u.id, "synthetic test reason"), 403);
    await rejects(resetTwoFactor(actor, u.id, "synthetic test reason"), 403);
    await rejects(deleteAccount(u.id, { allowOwner: true } as never), 403);
    await expect(db.user.update({ where: { id: u.id }, data: { role: "USER" } })).rejects.toThrow();
    await expect(db.user.update({ where: { id: u.id }, data: { state: "SUSPENDED" } })).rejects.toThrow();
    await expect(db.user.update({ where: { id: u.id }, data: { isSuperAdmin: false } })).rejects.toThrow();
    await expect(db.user.delete({ where: { id: u.id } })).rejects.toThrow();
    await expect(db.user.update({ where: { id: other.id }, data: { isSuperAdmin: true } })).rejects.toThrow(); // only one, ever
    expect(await db.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ role: "OWNER", state: "ACTIVE", isSuperAdmin: true });
  });
});
