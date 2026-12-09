import { db } from "../db";
import { env } from "../env";
import { hmac, safeEqual } from "../crypto";
import { readPrefs } from "../account";
import { isTopic, TOPIC_INFO, type Topic } from "./shared";
import { DEFAULT_SETTINGS } from "./prefs";

/**
 * One-click unsubscribe tokens. A token names one user and one scope (a topic, or "email" for all email) and is
 * signed with HMAC-SHA256 under SESSION_SECRET, so it cannot be forged or moved to another user or scope. It does not
 * expire: a link in an old email must keep working. It can only ever switch email OFF for that scope (or undo that).
 */
export type UnsubScope = Topic | "email";
const isScope = (v: string): v is UnsubScope => v === "email" || isTopic(v);

const sign = (userId: string, scope: string) => hmac(`unsub|v1|${userId}|${scope}`, "unsubscribe").slice(0, 32);

export function unsubscribeToken(userId: string, scope: UnsubScope): string {
  return `v1.${userId}.${scope}.${sign(userId, scope)}`;
}

export function verifyUnsubscribeToken(token: unknown): { userId: string; scope: UnsubScope } | null {
  if (typeof token !== "string" || token.length > 200) return null;
  const m = /^v1\.([a-z0-9]{10,40})\.([a-z_]{3,40})\.([0-9a-f]{32})$/.exec(token);
  if (!m || !isScope(m[2])) return null;
  return safeEqual(sign(m[1], m[2]), m[3]) ? { userId: m[1], scope: m[2] } : null;
}

export const unsubscribeUrl = (userId: string, scope: UnsubScope) => `${env.origin}/unsubscribe?t=${encodeURIComponent(unsubscribeToken(userId, scope))}`;
/** RFC 8058 one-click endpoint (POST "List-Unsubscribe=One-Click"). */
export const oneClickUrl = (userId: string, scope: UnsubScope) => `${env.origin}/api/notifications/unsubscribe?t=${encodeURIComponent(unsubscribeToken(userId, scope))}`;
export const PREFERENCES_PATH = "/dashboard?tab=notifications";

export const scopeLabel = (scope: UnsubScope) => (scope === "email" ? "all CS2Police emails" : `${TOPIC_INFO[scope].label} emails`);

/**
 * Applies (or, with `resubscribe`, undoes) an unsubscribe. Idempotent. Unknown or deleted users are a no-op that
 * still reports success, so the endpoint never reveals whether an account exists.
 */
export async function applyUnsubscribe(userId: string, scope: UnsubScope, resubscribe = false): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, state: true, notifyPrefs: true } });
  if (!user || user.state === "DELETED") return false;
  const on = resubscribe;
  if (scope === "email") {
    // All email off: the master email switch and the older account-level email preference.
    await db.notificationSetting.upsert({ where: { userId }, create: { userId, ...DEFAULT_SETTINGS, emailEnabled: on }, update: { emailEnabled: on } });
    await db.user.update({ where: { id: userId }, data: { notifyPrefs: { ...readPrefs(user.notifyPrefs), email: on } } });
  } else {
    const existing = await db.notificationTopicPref.findUnique({ where: { userId_topic: { userId, topic: scope } } });
    if (existing) await db.notificationTopicPref.update({ where: { userId_topic: { userId, topic: scope } }, data: { email: on } });
    else await db.notificationTopicPref.create({ data: { userId, topic: scope, email: on } });
    if (on) await db.notificationSetting.upsert({ where: { userId }, create: { userId, ...DEFAULT_SETTINGS, emailEnabled: true }, update: { emailEnabled: true } });
  }
  return true;
}
