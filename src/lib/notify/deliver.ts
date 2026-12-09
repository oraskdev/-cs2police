import { db } from "../db";
import { env } from "../env";
import { sendNotificationEmail, type EmailResult } from "../email";
import { effectiveChannels, pushConfigured, settingsFor, topicPrefsFor } from "./prefs";
import { sendPushToUser, type PushResult } from "./push";
import { isTopic, TOPIC_INFO, type Topic, type TopicChannels } from "./shared";
import { oneClickUrl, PREFERENCES_PATH, unsubscribeUrl } from "./unsubscribe";

export type NotifyPayload = {
  /** Short subject: email subject, push title and in-app heading. */
  subject: string;
  /** Plain-text body used in-app and as the push text (trimmed). */
  body: string;
  /** Same-site path to open (push click, email button). */
  url?: string;
  /** Longer plain-text email body. Defaults to `body` plus the link. */
  emailText?: string;
  /** Push tag: a newer notification with the same tag replaces the older one on the device. */
  tag?: string;
};

export type NotifyResult = {
  delivered: boolean;
  channels: TopicChannels;
  inApp: "SENT" | "OFF";
  email: EmailResult["status"] | "OFF";
  push: PushResult | "OFF";
};

/** Resend allows about 2 requests per second on the default plan: keep sends at least this far apart. */
export const EMAIL_MIN_GAP_MS = 600;
let lastEmailAt = 0;
async function emailSlot() {
  const wait = lastEmailAt + EMAIL_MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastEmailAt = Date.now();
}

/**
 * The single entry point for user notifications. Reads the user's preferences and fans out to every channel the
 * user enabled for `topic` (in-app, email with one-click unsubscribe, browser push). Channels that cannot be used
 * (no verified email, push not configured or no subscribed device) are skipped. Never throws for delivery errors.
 *
 * Other features (e.g. price alerts: topic "price_alert") call this; they never send email or push directly.
 */
export async function notifyUser(userId: string, topic: Topic, payload: NotifyPayload): Promise<NotifyResult> {
  const off: NotifyResult = { delivered: false, channels: { inApp: false, email: false, push: false }, inApp: "OFF", email: "OFF", push: "OFF" };
  if (!isTopic(topic)) throw new Error(`unknown notification topic: ${String(topic)}`);
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, state: true, email: true, emailVerifiedAt: true } });
  if (!user || user.state !== "ACTIVE") return off;
  const [s, topics, pushDevices] = await Promise.all([settingsFor(userId), topicPrefsFor(userId), pushConfigured() ? db.pushSubscription.count({ where: { userId } }) : Promise.resolve(0)]);
  const emailVerified = !!(user.email && user.emailVerifiedAt);
  const ch = effectiveChannels(s, topics[topic], { emailVerified, pushAvailable: pushConfigured(), pushDevices });
  const result: NotifyResult = { ...off, channels: ch };
  const subject = payload.subject.slice(0, 180);
  const link = payload.url ? `${env.origin}${payload.url}` : null;

  if (ch.email && user.email) {
    await emailSlot();
    const text = payload.emailText ?? `${payload.body}${link ? `\n\n${link}` : ""}`;
    const r = await sendNotificationEmail(user.email, subject, text, {
      unsubscribeUrl: unsubscribeUrl(userId, topic), oneClickUrl: oneClickUrl(userId, topic),
      preferencesUrl: `${env.origin}${PREFERENCES_PATH}`, label: `${TOPIC_INFO[topic].label} emails`,
    });
    result.email = r.status;
  }
  if (ch.push) result.push = await sendPushToUser(userId, { title: subject, body: payload.body, url: payload.url, tag: payload.tag ?? topic });
  if (ch.inApp) {
    await db.notification.create({
      data: { userId, type: topic, channel: result.email === "SENT" ? "email" : "inapp", status: "SENT", sentAt: new Date(), subject, body: `${payload.body}${link ? `\n${link}` : ""}`.slice(0, 4000) },
    });
    result.inApp = "SENT";
  }
  result.delivered = result.inApp === "SENT" || result.email === "SENT" || (result.push !== "OFF" && result.push.sent > 0);
  return result;
}
