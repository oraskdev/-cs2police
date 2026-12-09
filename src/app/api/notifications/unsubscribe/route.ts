import { json, route } from "@/lib/http";
import { HttpError } from "@/lib/session";
import { applyUnsubscribe, scopeLabel, verifyUnsubscribeToken } from "@/lib/notify/unsubscribe";

/**
 * One-click unsubscribe (RFC 8058). Mail providers POST "List-Unsubscribe=One-Click" here from their own servers, so
 * there is no Origin header and no session: the signed token in the URL is the only authorisation, and it can only
 * switch email off for one user and one scope (or, with ?resubscribe=1 from our own page, undo that).
 */
export const POST = route(async (req) => {
  const url = new URL(req.url);
  const v = verifyUnsubscribeToken(url.searchParams.get("t"));
  if (!v) throw new HttpError(400, "This unsubscribe link is not valid. Open your notification settings instead.", "bad_token");
  const resubscribe = url.searchParams.get("resubscribe") === "1";
  await applyUnsubscribe(v.userId, v.scope, resubscribe);
  return json({ ok: true, scope: v.scope, label: scopeLabel(v.scope), subscribed: resubscribe });
}, { csrf: false });
