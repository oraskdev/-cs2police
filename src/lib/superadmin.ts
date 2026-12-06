import { hash, verify } from "@node-rs/argon2";
import type { User } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { randomToken, sha256, ipHash } from "./crypto";
import { rateLimit } from "./ratelimit";
import { audit } from "./audit";
import { HttpError, clientIp } from "./session";
import { sendSecurityEmail } from "./email";

/**
 * Email + password sign-in for the super-administrator (the protected owner account).
 * Independent of Steam. Argon2id hashes; forced password change after bootstrap; TOTP is still required afterwards.
 */
// Argon2id (algorithm 2), OWASP-recommended parameters: 19 MiB memory, 2 iterations, 1 lane.
const ARGON = { algorithm: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1, outputLen: 32 };
const SUPER_STEAM_ID = "superadmin"; // placeholder in the unique SteamID column: this account has no Steam identity
const RESET_MINUTES = 30;
export const PASSWORD_MIN = 12;

export const hashPassword = (pw: string) => hash(pw, ARGON);
export async function verifyPassword(h: string, pw: string): Promise<boolean> {
  try { return await verify(h, pw); } catch { return false; }
}

const normEmail = (e: string) => e.trim().toLowerCase();
let dummyHash: Promise<string> | null = null;

/** Creates the super-administrator once, from protected environment variables. Later changes to those variables are ignored. */
export async function ensureSuperAdmin(): Promise<User | null> {
  const existing = await db.user.findFirst({ where: { isSuperAdmin: true } });
  if (existing) return existing;
  const email = env.adminBootstrapEmail, pw = env.adminBootstrapPassword;
  if (!email || !pw || pw.length < PASSWORD_MIN) return null;
  try {
    const u = await db.user.create({
      data: { steamId: SUPER_STEAM_ID, personaName: "Owner", email: normEmail(email), emailVerifiedAt: new Date(), role: "OWNER", isSuperAdmin: true, passwordHash: await hashPassword(pw), mustChangePassword: true },
    });
    await audit({ actorId: null, actorRole: "system", action: "superadmin.bootstrap", subjectType: "User", subjectId: u.id });
    return u;
  } catch {
    return db.user.findFirst({ where: { isSuperAdmin: true } }); // created concurrently
  }
}

export function assertPasswordPolicy(pw: string) {
  if (pw.length < PASSWORD_MIN) throw new HttpError(400, `Use at least ${PASSWORD_MIN} characters.`, "weak_password");
  if (pw.length > 200) throw new HttpError(400, "That password is too long.", "weak_password");
  if (new Set(pw).size < 6) throw new HttpError(400, "That password is too repetitive.", "weak_password");
  if (env.adminBootstrapPassword && pw === env.adminBootstrapPassword) throw new HttpError(400, "Choose a password different from the initial one.", "weak_password");
}

/** Returns the user on success. Failures are indistinguishable to the caller and are rate limited per address and per email. */
export async function loginWithPassword(emailRaw: string, password: string): Promise<User> {
  const email = normEmail(emailRaw), ip = ipHash(await clientIp());
  const bad = new HttpError(401, "Email or password is not correct.", "bad_credentials");
  const [a, b] = await Promise.all([rateLimit(`pwlogin:ip:${ip}`, 10, 900), rateLimit(`pwlogin:em:${sha256(email)}`, 6, 900)]);
  if (!a.ok || !b.ok) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.", "rate_limited");
  await ensureSuperAdmin();
  const u = await db.user.findFirst({ where: { isSuperAdmin: true, email, passwordHash: { not: null }, state: "ACTIVE" } });
  // Always spend the same hashing time, so a wrong email cannot be told apart from a wrong password.
  const ok = await verifyPassword(u?.passwordHash ?? (await (dummyHash ??= hashPassword("not-a-real-password"))), password);
  if (!u || !ok) {
    await audit({ actorId: u?.id ?? null, actorRole: u ? u.role : "anonymous", action: "superadmin.login_failed", subjectType: "User", subjectId: u?.id ?? "unknown", ipHash: ip });
    throw bad;
  }
  await db.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
  await audit({ actorId: u.id, actorRole: u.role, action: "superadmin.login", subjectType: "User", subjectId: u.id, ipHash: ip });
  return u;
}

export async function changePassword(user: User, current: string, next: string, keepSessionId?: string): Promise<void> {
  if (!user.passwordHash) throw new HttpError(400, "This account does not use a password.", "no_password");
  if (!(await rateLimit(`pwchange:${user.id}`, 8, 900)).ok) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.", "rate_limited");
  if (!(await verifyPassword(user.passwordHash, current))) throw new HttpError(400, "The current password is not correct.", "bad_credentials");
  if (current === next) throw new HttpError(400, "The new password must be different from the current one.", "weak_password");
  assertPasswordPolicy(next);
  await setPassword(user, next, keepSessionId, "superadmin.password_changed");
}

async function setPassword(user: User, next: string, keepSessionId: string | undefined, action: string) {
  const passwordHash = await hashPassword(next);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() } });
    await tx.session.updateMany({ where: { userId: user.id, revokedAt: null, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) }, data: { revokedAt: new Date(), revokedReason: "password changed" } });
    await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await audit({ actorId: user.id, actorRole: user.role, action, subjectType: "User", subjectId: user.id }, tx);
  });
}

/** Always resolves the same way, whether or not the address matches, so it cannot be used to probe for the owner's email. */
export async function requestPasswordReset(emailRaw: string): Promise<void> {
  const email = normEmail(emailRaw), ip = ipHash(await clientIp());
  const [a, b] = await Promise.all([rateLimit(`pwreset:ip:${ip}`, 5, 3600), rateLimit(`pwreset:em:${sha256(email)}`, 3, 3600)]);
  if (!a.ok || !b.ok) return;
  await ensureSuperAdmin();
  const u = await db.user.findFirst({ where: { isSuperAdmin: true, email, state: "ACTIVE" } });
  if (!u) return;
  const token = randomToken(32);
  await db.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) } });
  const r = await sendSecurityEmail(email, "Reset your CS2Police admin password",
    `A password reset was requested for the CS2Police administrator account.\n\nOpen this link within ${RESET_MINUTES} minutes to choose a new password:\n${env.origin}/admin/reset?token=${token}\n\nIf you did not request this, ignore this email: your password stays unchanged. Your authenticator code is still required to sign in.`);
  await audit({ actorId: u.id, actorRole: u.role, action: "superadmin.reset_requested", subjectType: "User", subjectId: u.id, ipHash: ip, after: { email: r.status } });
}

export async function resetPassword(token: string, next: string): Promise<void> {
  const ip = ipHash(await clientIp());
  if (!(await rateLimit(`pwresetuse:ip:${ip}`, 10, 900)).ok) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.", "rate_limited");
  const invalid = new HttpError(400, "This reset link is not valid or has expired. Request a new one.", "bad_token");
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) throw invalid;
  const row = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) throw invalid;
  const u = await db.user.findUnique({ where: { id: row.userId } });
  if (!u || !u.isSuperAdmin || u.state !== "ACTIVE") throw invalid;
  assertPasswordPolicy(next);
  await setPassword(u, next, undefined, "superadmin.password_reset");
}

// ——— Two-factor recovery codes (all staff) ———
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const RECOVERY_CODE_RE = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/** Replaces all recovery codes. The plain codes are returned once and never stored. */
export async function generateRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: 10 }, () => {
    const b = crypto.getRandomValues(new Uint8Array(10));
    const s = Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join("");
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
  await db.user.update({ where: { id: userId }, data: { recoveryCodeHashes: codes.map((c) => sha256(`rc:${normCode(c)}`)) } });
  return codes;
}

/** Single use: a matching code is removed atomically. */
export async function consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
  const h = sha256(`rc:${normCode(code)}`);
  const n = await db.$executeRaw`UPDATE "User" SET "recoveryCodeHashes" = array_remove("recoveryCodeHashes", ${h}) WHERE id = ${userId} AND ${h} = ANY("recoveryCodeHashes")`;
  return n === 1;
}
