import { z } from "zod";
import QRCode from "qrcode";
import { body, fail, json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { can } from "@/lib/rbac";
import { markMfa, totpCheck, totpSetup } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { RECOVERY_CODE_RE, consumeRecoveryCode, generateRecoveryCodes } from "@/lib/superadmin";

async function staff() {
  const a = await requireUser();
  if (!can(a.user.role, "admin.access")) throw new HttpError(404, "Not found");
  return a;
}

/** Begin enrolment: returns the secret + QR once, only while 2FA is not yet enabled. */
export const GET = route(async () => {
  const a = await staff();
  if (a.user.totpEnabledAt) return json({ enabled: true, verified: !!a.session.mfaVerifiedAt });
  const s = await totpSetup(a);
  return json({ enabled: false, secret: s.secret, qr: await QRCode.toDataURL(s.otpauth, { margin: 1, width: 220, color: { dark: "#0B111B", light: "#FFFFFF" } }) });
});

/**
 * Verify a 6-digit authenticator code, or a single-use recovery code.
 * The first successful authenticator code enables 2FA and returns ten recovery codes, shown once.
 */
export const POST = route(async (req) => {
  const a = await staff();
  const b = await body(req, z.object({ code: z.string().regex(/^\d{6}$/).optional(), recoveryCode: z.string().regex(RECOVERY_CODE_RE).optional() }).refine((v) => !!v.code !== !!v.recoveryCode, "Send one code."));
  if (b.recoveryCode) {
    if (!a.user.totpEnabledAt) return fail(400, "Two-factor authentication is not set up yet.", "not_enrolled");
    if (!(await rateLimit(`totp:${a.user.id}`, 8, 600)).ok) return fail(429, "Too many incorrect codes. Wait ten minutes and try again.", "rate_limited");
    if (!(await consumeRecoveryCode(a.user.id, b.recoveryCode))) {
      await audit({ actorId: a.user.id, actorRole: a.user.role, action: "mfa.recovery_failed", subjectType: "User", subjectId: a.user.id });
      return fail(400, "That recovery code is not valid or was already used.", "bad_code");
    }
    await markMfa(a);
    const left = (await db.user.findUniqueOrThrow({ where: { id: a.user.id }, select: { recoveryCodeHashes: true } })).recoveryCodeHashes.length;
    await audit({ actorId: a.user.id, actorRole: a.user.role, action: "mfa.recovery_used", subjectType: "User", subjectId: a.user.id, after: { remaining: left } });
    return json({ ok: true, recoveryCodesLeft: left });
  }
  const ok = await totpCheck(a, b.code!);
  if (!ok) {
    await audit({ actorId: a.user.id, actorRole: a.user.role, action: "mfa.failed", subjectType: "User", subjectId: a.user.id });
    return fail(400, "That code is not valid. Check your authenticator app and the time on your device.", "bad_code");
  }
  const first = !a.user.totpEnabledAt;
  await markMfa(a, first);
  return json({ ok: true, ...(first ? { recoveryCodes: await generateRecoveryCodes(a.user.id) } : {}) });
});
