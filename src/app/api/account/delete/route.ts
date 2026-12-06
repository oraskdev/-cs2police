import { cookies } from "next/headers";
import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { HttpError, requireUser, SESSION_COOKIE } from "@/lib/session";
import { deleteAccount, DELETE_CONFIRM_PHRASE } from "@/lib/account";
import { rateLimit } from "@/lib/ratelimit";

/** Self-service account deletion. Requires the exact confirmation phrase; OWNER accounts are refused with the reason. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const rl = await rateLimit(`account-delete:${user.id}`, 5, 3600);
  if (!rl.ok) throw new HttpError(429, "Too many attempts. Try again later.", "rate_limited");
  const b = await body(req, z.object({ confirm: z.string().max(40) }).strict());
  if (b.confirm.trim() !== DELETE_CONFIRM_PHRASE) throw new HttpError(400, `Type ${DELETE_CONFIRM_PHRASE} exactly to confirm.`, "confirmation_mismatch");
  const r = await deleteAccount(user.id);
  (await cookies()).delete(SESSION_COOKIE);
  return json({ ok: true, removed: r.removed, steamIdRetained: r.steamIdRetained });
});
