import { json, route } from "@/lib/http";
import { requireUser, reauthFresh, HttpError } from "@/lib/session";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { generateRecoveryCodes } from "@/lib/superadmin";

/** Replace all recovery codes. Needs an authenticator code entered within the last 10 minutes. Old codes stop working. */
export const POST = route(async () => {
  const a = await requireUser();
  if (!can(a.user.role, "admin.access")) throw new HttpError(404, "Not found");
  if (!a.user.totpEnabledAt || !a.session.mfaVerifiedAt) throw new HttpError(403, "Two-factor verification required.", "mfa_required");
  if (!reauthFresh(a.session)) throw new HttpError(403, "Please re-enter your authenticator code to confirm this sensitive action.", "reauth_required");
  const codes = await generateRecoveryCodes(a.user.id);
  await audit({ actorId: a.user.id, actorRole: a.user.role, action: "mfa.recovery_regenerated", subjectType: "User", subjectId: a.user.id });
  return json({ recoveryCodes: codes });
});
