import { notFound, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { authenticator } from "otplib";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { getAuth, mfaFresh, requirePermission, HttpError, clientIp, type Auth } from "./session";
import { can, type Permission } from "./rbac";
import { route } from "./http";
import { audit, type AuditInput } from "./audit";
import { ipHash } from "./crypto";
import { rateLimit } from "./ratelimit";

authenticator.options = { window: 1 };

/**
 * Guard for server-rendered admin pages.
 * Anonymous → sign-in. Non-staff → 404 (the admin area is not disclosed). Staff without a verified
 * second factor on this session → /admin/mfa. Missing permission → 404.
 */
export async function adminPage(perm: Permission = "admin.access"): Promise<Auth> {
  const a = await getAuth();
  if (!a) redirect("/admin/login");
  if (!can(a.user.role, "admin.access")) notFound();
  if (a.user.mustChangePassword) redirect("/admin/password");
  // Two-factor is optional (owner decision, 2026-12-06): enforced only for accounts that have enrolled.
  if (a.user.totpEnabledAt && !mfaFresh(a.session)) redirect("/admin/mfa");
  if (!can(a.user.role, perm)) notFound();
  return a;
}

type Ctx<P> = { auth: Auth; params: P; req: NextRequest; log: (a: Omit<AuditInput, "actorId" | "actorRole" | "ipHash">) => Promise<void> };

/** Guard for admin API routes: CSRF + RBAC + TOTP session + re-auth for sensitive permissions, with an audit helper. */
export function adminRoute<P = Record<string, string>>(perm: Permission, fn: (ctx: Ctx<P>) => Promise<Response>) {
  return route<P>(async (req, params) => {
    const auth = await requirePermission(perm);
    const ip = ipHash(await clientIp());
    return fn({ auth, params, req, log: (a) => audit({ ...a, actorId: auth.user.id, actorRole: auth.user.role, ipHash: ip }) });
  });
}

export function requireReason(reason: string | undefined | null): string {
  const r = (reason ?? "").trim();
  if (r.length < 5) throw new HttpError(400, "A reason of at least 5 characters is required for this action.", "reason_required");
  return r.slice(0, 500);
}

// ——— TOTP (independent second factor for staff) ———
export async function totpSetup(auth: Auth): Promise<{ secret: string; otpauth: string }> {
  if (auth.user.totpEnabledAt) throw new HttpError(409, "Two-factor authentication is already enabled.", "already_enabled");
  const secret = authenticator.generateSecret(20);
  await db.user.update({ where: { id: auth.user.id }, data: { totpSecretEnc: encrypt(secret) } });
  return { secret, otpauth: authenticator.keyuri(auth.user.personaName.replace(/[:]/g, ""), "CS2Police Admin", secret) };
}

export async function totpCheck(auth: Auth, code: string): Promise<boolean> {
  const rl = await rateLimit(`totp:${auth.user.id}`, 8, 600);
  if (!rl.ok) throw new HttpError(429, "Too many incorrect codes. Wait ten minutes and try again.", "rate_limited");
  const u = await db.user.findUniqueOrThrow({ where: { id: auth.user.id } });
  if (!u.totpSecretEnc || !/^\d{6}$/.test(code)) return false;
  return authenticator.check(code, decrypt(u.totpSecretEnc));
}

export async function markMfa(auth: Auth, enable = false) {
  const now = new Date();
  await db.session.update({ where: { id: auth.session.id }, data: { mfaVerifiedAt: now, reauthAt: now } });
  if (enable) {
    await db.user.update({ where: { id: auth.user.id }, data: { totpEnabledAt: now } });
    await audit({ actorId: auth.user.id, actorRole: auth.user.role, action: "mfa.enabled", subjectType: "User", subjectId: auth.user.id });
  }
}

/** Parses common list params: page, size, q, sort, from, to. */
export function listParams(sp: URLSearchParams | Record<string, string | string[] | undefined>, defSize = 25) {
  const get = (k: string) => (sp instanceof URLSearchParams ? sp.get(k) : typeof sp[k] === "string" ? (sp[k] as string) : undefined) ?? undefined;
  const page = Math.max(1, Math.min(10_000, Number(get("page")) || 1));
  const size = Math.max(5, Math.min(100, Number(get("size")) || defSize));
  const d = (v?: string) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v) : undefined);
  return { page, size, skip: (page - 1) * size, take: size, q: (get("q") ?? "").trim().slice(0, 100), from: d(get("from")), to: d(get("to")), get };
}
