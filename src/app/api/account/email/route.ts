import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { EMAIL_SCHEMA, removeEmail, requestEmailVerification } from "@/lib/account";

/** Add or change the optional email. The address is only verified after the emailed link is opened. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const { email } = await body(req, EMAIL_SCHEMA);
  const r = await requestEmailVerification(user, email);
  return json({ status: r.status, message: r.message }, r.status === "SENT" ? 202 : 200);
});

export const DELETE = route(async () => {
  const { user } = await requireUser();
  await removeEmail(user.id);
  return json({ ok: true });
});
