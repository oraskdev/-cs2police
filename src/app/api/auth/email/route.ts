import { cookies } from "next/headers";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { body, json, route } from "@/lib/http";
import { clientIp, cookieOptions, createSession, getMember, HttpError } from "@/lib/session";
import { CODE_TTL, requestCode, verifyCode } from "@/lib/email-login";

const schema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    locale: z.enum(LOCALES),
    code: z
      .string()
      .regex(/^[0-9]{8}$/)
      .optional(),
  })
  .strict();
const cookie = "cs2p_email_login";
export const POST = route(async (req) => {
  if (await getMember()) throw new HttpError(409, "Sign out before switching accounts");
  const { email, code, locale } = await body(req, schema);
  const jar = await cookies();
  if (!code) {
    const nonce = await requestCode(email, await clientIp(), locale);
    jar.set(cookie, nonce, { ...cookieOptions(CODE_TTL), path: "/api/auth/email" });
  } else {
    const nonce = jar.get(cookie)?.value;
    if (!nonce) throw new HttpError(401, "Request a new code");
    const user = await verifyCode(email, nonce, code);
    await createSession(user);
    jar.set(cookie, "", { ...cookieOptions(0), path: "/api/auth/email" });
  }
  return json({ ok: true });
});
