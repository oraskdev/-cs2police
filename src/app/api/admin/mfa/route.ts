import { z } from "zod";
import QRCode from "qrcode";
import { body, fail, json, route } from "@/lib/http";
import { requireUser, HttpError } from "@/lib/session";
import { can } from "@/lib/rbac";
import { markMfa, totpCheck, totpSetup } from "@/lib/admin";
import { audit } from "@/lib/audit";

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

/** Verify a code: enables 2FA on first success, verifies this session, and refreshes the re-auth window. */
export const POST = route(async (req) => {
  const a = await staff();
  const b = await body(req, z.object({ code: z.string().regex(/^\d{6}$/) }));
  const ok = await totpCheck(a, b.code);
  if (!ok) {
    await audit({ actorId: a.user.id, actorRole: a.user.role, action: "mfa.failed", subjectType: "User", subjectId: a.user.id });
    return fail(400, "That code is not valid. Check your authenticator app and the time on your device.", "bad_code");
  }
  await markMfa(a, !a.user.totpEnabledAt);
  return json({ ok: true });
});
