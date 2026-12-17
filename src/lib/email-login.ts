import { randomInt } from "node:crypto";
import { hmac, randomToken, safeEqual, sha256 } from "./crypto";
import { db } from "./db";
import { env } from "./env";
import { rateLimit } from "./ratelimit";
import { HttpError } from "./session";
import { flag } from "./settings";
import { providerFetch } from "./usage";
import type { Locale } from "@/i18n/config";
import { predictionText } from "@/i18n/predictions";

export const CODE_TTL = 600;
function digest(email: string, nonce: string, code: string) {
  return hmac(JSON.stringify([email, nonce, code]), "prediction-signin");
}

export async function requestCode(email: string, ip: string, locale: Locale) {
  if (!env.resendApiKey) throw new HttpError(503, "Email unavailable");
  if (
    !(await rateLimit("otp-ip:" + hmac(ip, "otp"), 12, 3600)).ok ||
    !(await rateLimit("otp-address:" + hmac(email, "otp"), 4, 3600)).ok
  )
    throw new HttpError(429, "Try again later");
  const nonce = randomToken();
  const id = sha256(nonce);
  const code = randomInt(100000000).toString().padStart(8, "0");
  await db.emailLoginCode.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.emailLoginCode.create({
    data: { id, digest: digest(email, nonce, code), expiresAt: new Date(Date.now() + CODE_TTL * 1000) },
  });
  const t = predictionText[locale];
  const response = await providerFetch(
    "resend",
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: { Authorization: "Bearer " + env.resendApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [email],
        subject: "CS2Police · " + t.email,
        text: ["CS2Police.com", t.code, code, t.privateCode].join("\n\n"),
      }),
    },
    { retries: 0 },
  ).catch(() => null);
  if (!response?.ok) {
    await db.emailLoginCode.deleteMany({ where: { id } });
    throw new HttpError(503, "Email unavailable");
  }
  return nonce;
}

export async function verifyCode(email: string, nonce: string, code: string) {
  const id = sha256(nonce);
  const allowNew = await flag("flag.signups");
  // A failed attempt must commit too. UPDATE holds the challenge lock through consumption.
  const user = await db.$transaction(async (tx) => {
    const counted = await tx.emailLoginCode.updateMany({
      where: { id, attempts: { lt: 5 }, expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
    if (!counted.count) return null;
    const challenge = await tx.emailLoginCode.findUniqueOrThrow({ where: { id } });
    if (!safeEqual(challenge.digest, digest(email, nonce, code))) return null;
    await tx.emailLoginCode.delete({ where: { id } });
    // Notification addresses on Steam and administrator accounts never act as login credentials.
    const where = { emailLogin: email };
    const member = allowNew
      ? await tx.user.upsert({
          where,
          update: { lastActiveAt: new Date() },
          create: {
            ...where,
            email,
            emailVerifiedAt: new Date(),
            steamId: "email:" + randomToken(16),
            personaName: "Prediction member",
          },
        })
      : await tx.user.findUnique({ where });
    if (!member || member.role !== "USER" || member.state !== "ACTIVE" || !member.steamId.startsWith("email:"))
      return null;
    return member;
  });
  if (!user) throw new HttpError(401, "Invalid or expired code");
  return user;
}
