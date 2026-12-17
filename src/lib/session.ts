import { cookies, headers } from "next/headers";
import type { Role, Session, User } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { ipHash, randomToken, sha256 } from "./crypto";
import { can, SENSITIVE, type Permission } from "./rbac";

export const SESSION_COOKIE = "cs2p_session";
const SESSION_DAYS = 30;
const STAFF_SESSION_HOURS = 12;
export const REAUTH_WINDOW_MS = 10 * 60_000;

export type Auth = { user: User; session: Session };

export async function clientIp(): Promise<string> {
  const h = await headers();
  // Render/CDN put the client address first in X-Forwarded-For.
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "0.0.0.0").trim();
}

export function cookieOptions(maxAgeSec: number) {
  return { httpOnly: true, secure: env.origin.startsWith("https://"), sameSite: "lax" as const, path: "/", maxAge: maxAgeSec };
}

/** Creates a brand-new session (fresh identifier on every login = rotation; prevents fixation). */
export async function createSession(user: User): Promise<void> {
  const token = randomToken(32);
  const h = await headers();
  const staff = user.role !== "USER";
  const ttlMs = staff ? STAFF_SESSION_HOURS * 3600_000 : SESSION_DAYS * 86400_000;
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + ttlMs),
      userAgent: (h.get("user-agent") ?? "").slice(0, 200),
      ipHash: ipHash(await clientIp()),
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(Math.floor(ttlMs / 1000)));
}

export async function getMember(): Promise<Auth | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length < 20) return null;
  const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const { user, ...rest } = session;
  if (user.state !== "ACTIVE" || (user.steamId.startsWith("email:") && (!user.emailLogin || user.role !== "USER"))) return null;
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    const now = new Date();
    await Promise.all([
      db.session.update({ where: { id: session.id }, data: { lastSeenAt: now } }),
      db.user.update({ where: { id: user.id }, data: { lastActiveAt: now } }),
    ]).catch(() => {});
  }
  return { user, session: rest as Session };
}

// Email members can use predictions and their own receipts, never Steam or staff capabilities.
export async function getAuth(): Promise<Auth | null> {
  const a = await getMember();
  return a?.user.steamId.startsWith("email:") ? null : a;
}

export async function requireMember(): Promise<Auth> {
  const a = await getMember();
  if (!a) throw new HttpError(401, "Please sign in.", "unauthenticated");
  return a;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date(), revokedReason: "logout" } });
  jar.delete(SESSION_COOKIE);
}

export async function revokeUserSessions(userId: string, reason: string, exceptSessionId?: string): Promise<number> {
  const r = await db.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  return r.count;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export async function requireUser(): Promise<Auth> {
  const a = await getAuth();
  if (!a) throw new HttpError(401, "Sign in with Steam to continue.", "unauthenticated");
  return a;
}

export function mfaFresh(session: Session): boolean {
  return !!session.mfaVerifiedAt;
}
export function reauthFresh(session: Session): boolean {
  return !!session.reauthAt && Date.now() - session.reauthAt.getTime() < REAUTH_WINDOW_MS;
}

/**
 * Server-side authorization for staff endpoints:
 * role permission + enrolled, verified TOTP for this session + fresh re-authentication for sensitive actions.
 */
export async function requirePermission(perm: Permission): Promise<Auth> {
  const a = await requireUser();
  if (!can(a.user.role, perm)) throw new HttpError(403, "You do not have permission for this action.", "forbidden");
  if (a.user.mustChangePassword) throw new HttpError(403, "Change your initial password before using the admin area.", "password_change_required");
  if (a.user.totpEnabledAt && !mfaFresh(a.session)) throw new HttpError(403, "Two-factor verification required.", "mfa_required");
  if (a.user.totpEnabledAt && SENSITIVE.includes(perm) && !reauthFresh(a.session)) throw new HttpError(403, "Please re-enter your authenticator code to confirm this sensitive action.", "reauth_required");
  return a;
}

export function isStaff(role: Role): boolean {
  return role !== "USER";
}
