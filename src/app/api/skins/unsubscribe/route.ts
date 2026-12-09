import { z } from "zod";
import { body, fail, json, route } from "@/lib/http";
import { db } from "@/lib/db";
import { checkUnsubscribeToken } from "@/lib/skins/alerts";

const S = z.object({ a: z.string().min(1).max(40), t: z.string().min(1).max(80) }).strict();

/** One-click "stop emails for this alert" from the link in an alert email. The signed token is the authorisation. */
export const POST = route(async (req) => {
  const b = await body(req, S);
  if (!checkUnsubscribeToken(b.a, b.t)) return fail(400, "This unsubscribe link is not valid.", "bad_token");
  const r = await db.priceAlert.updateMany({ where: { id: b.a }, data: { email: false } });
  return json({ ok: true, found: r.count > 0 });
});
