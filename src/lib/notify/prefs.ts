import { z } from "zod";
import { db } from "../db";
import { env } from "../env";
import {
  BRIEFING_SUBJECTS, CHANNELS, LEAD_MAX, LEAD_MIN, TIME_RE, TOPICS, defaultTopicChannels, isValidTimeZone,
  type BriefingSubject, type Channel, type Topic, type TopicChannels,
} from "./shared";

/** Everything the preferences page needs, already resolved against defaults. Never contains secrets. */
export type NotificationPrefsView = {
  timezone: string;
  channels: Record<Channel, boolean>;
  topics: Record<Topic, TopicChannels>;
  briefingHour: number;
  briefingSubjects: BriefingSubject[];
  trainingTime: string;
  matchLeadMinutes: number;
  /** Facts the UI needs to explain why a channel cannot be used. */
  emailVerified: boolean;
  email: string | null;
  pushAvailable: boolean;
  pushDevices: number;
};

export const DEFAULT_SETTINGS = {
  timezone: "UTC", inAppEnabled: true, emailEnabled: false, pushEnabled: false, briefingHour: 8,
  briefingSubjects: [...BRIEFING_SUBJECTS] as string[], trainingTime: "18:00", matchLeadMinutes: 30,
};

export const pushConfigured = () => !!(env.vapidPublicKey && env.vapidPrivateKey && env.vapidSubject);

const topicChannels = z.object({ inApp: z.boolean(), email: z.boolean(), push: z.boolean() }).strict();

export const PREFS_INPUT = z.object({
  timezone: z.string().max(64).refine(isValidTimeZone, "unknown time zone"),
  channels: topicChannels,
  topics: z.object(Object.fromEntries(TOPICS.map((t) => [t, topicChannels])) as Record<Topic, typeof topicChannels>).partial().strict(),
  briefingHour: z.number().int().min(0).max(23),
  briefingSubjects: z.array(z.enum(BRIEFING_SUBJECTS)).max(BRIEFING_SUBJECTS.length),
  trainingTime: z.string().regex(TIME_RE, "use HH:MM"),
  matchLeadMinutes: z.number().int().min(LEAD_MIN).max(LEAD_MAX),
}).strict();
export type PrefsInput = z.infer<typeof PREFS_INPUT>;

/** Settings row or defaults. Always scoped to one user id. */
export async function settingsFor(userId: string) {
  const row = await db.notificationSetting.findUnique({ where: { userId } });
  return row ?? { userId, ...DEFAULT_SETTINGS };
}

export async function topicPrefsFor(userId: string): Promise<Record<Topic, TopicChannels>> {
  const rows = await db.notificationTopicPref.findMany({ where: { userId } });
  const out = {} as Record<Topic, TopicChannels>;
  for (const t of TOPICS) {
    const r = rows.find((x) => x.topic === t);
    out[t] = r ? { inApp: r.inApp, email: r.email, push: r.push } : defaultTopicChannels(t);
  }
  return out;
}

export async function readNotificationPrefs(userId: string): Promise<NotificationPrefsView> {
  const [s, topics, user, pushDevices] = await Promise.all([
    settingsFor(userId),
    topicPrefsFor(userId),
    db.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } }),
    db.pushSubscription.count({ where: { userId } }),
  ]);
  const emailVerified = !!(user?.email && user.emailVerifiedAt);
  return {
    timezone: s.timezone,
    channels: { inApp: s.inAppEnabled, email: s.emailEnabled, push: s.pushEnabled },
    topics,
    briefingHour: s.briefingHour,
    briefingSubjects: s.briefingSubjects.filter((x): x is BriefingSubject => (BRIEFING_SUBJECTS as readonly string[]).includes(x)),
    trainingTime: s.trainingTime,
    matchLeadMinutes: s.matchLeadMinutes,
    emailVerified,
    email: emailVerified ? user!.email : null,
    pushAvailable: pushConfigured(),
    pushDevices,
  };
}

/**
 * Saves the whole preferences form for one user. Email can only be switched on with a verified address, and push
 * only when push is configured on the server; otherwise those switches are stored as off (never silently on).
 */
export async function saveNotificationPrefs(userId: string, input: PrefsInput): Promise<NotificationPrefsView> {
  const p = PREFS_INPUT.parse(input);
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
  const emailOk = !!(user?.email && user.emailVerifiedAt);
  const pushOk = pushConfigured();
  const settings = {
    timezone: p.timezone,
    inAppEnabled: p.channels.inApp,
    emailEnabled: p.channels.email && emailOk,
    pushEnabled: p.channels.push && pushOk,
    briefingHour: p.briefingHour,
    briefingSubjects: [...new Set(p.briefingSubjects)],
    trainingTime: p.trainingTime,
    matchLeadMinutes: p.matchLeadMinutes,
  };
  await db.$transaction([
    db.notificationSetting.upsert({ where: { userId }, create: { userId, ...settings }, update: settings }),
    ...Object.entries(p.topics).map(([topic, c]) => {
      const v = { inApp: c.inApp, email: c.email && emailOk, push: c.push && pushOk };
      return db.notificationTopicPref.upsert({ where: { userId_topic: { userId, topic } }, create: { userId, topic, ...v }, update: v });
    }),
  ]);
  return readNotificationPrefs(userId);
}

/** Effective channels for one topic: the master switch AND the topic switch AND the channel being usable. */
export function effectiveChannels(
  s: { inAppEnabled: boolean; emailEnabled: boolean; pushEnabled: boolean },
  t: TopicChannels,
  facts: { emailVerified: boolean; pushAvailable: boolean; pushDevices: number },
): TopicChannels {
  return {
    inApp: s.inAppEnabled && t.inApp,
    email: s.emailEnabled && t.email && facts.emailVerified,
    push: s.pushEnabled && t.push && facts.pushAvailable && facts.pushDevices > 0,
  };
}

/** User ids that want `topic` on at least one channel (used by the scheduled jobs to find candidates). */
export async function usersWantingTopic(topic: Topic): Promise<string[]> {
  const rows = await db.notificationTopicPref.findMany({
    where: { topic, OR: [{ inApp: true }, { email: true }, { push: true }], user: { state: "ACTIVE" } },
    select: { userId: true },
    take: 50_000,
  });
  return rows.map((r) => r.userId);
}

export { CHANNELS };
