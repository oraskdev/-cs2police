import { db } from "./db";
import { hmac, safeEqual } from "./crypto";
import { HttpError } from "./session";

const purpose = "chrome-read-name-reward-v1";

export function rewardConnection(sessionId: string) {
  return sessionId + "." + hmac(sessionId, purpose);
}

export async function rewardViewer(authorization: string) {
  const value = /^Bearer ([a-zA-Z0-9_-]{1,128})\.([a-f0-9]{64})$/.exec(authorization);
  const unauthorized = () => new HttpError(401, "Connect your dashboard again.", "connection_expired");
  if (!value || !safeEqual(value[2], hmac(value[1], purpose))) throw unauthorized();
  const session = await db.session.findUnique({ where: { id: value[1] }, select: {
    revokedAt: true, expiresAt: true, user: { select: { id: true, personaName: true, state: true } },
  } });
  if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.state !== "ACTIVE") throw unauthorized();
  return session.user;
}
