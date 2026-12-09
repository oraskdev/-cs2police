/**
 * Notification topics, channels and time-zone helpers. Pure: no database or server imports, so client
 * components (the preferences form) and tests can use it.
 */

export const CHANNELS = ["inApp", "email", "push"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABEL: Record<Channel, string> = { inApp: "In-app", email: "Email", push: "Browser push" };

export const TOPICS = ["daily_briefing", "training_reminder", "match_reminder", "price_alert", "team_event", "tournament_event"] as const;
export type Topic = (typeof TOPICS)[number];
export const isTopic = (v: unknown): v is Topic => typeof v === "string" && (TOPICS as readonly string[]).includes(v);

export const TOPIC_INFO: Record<Topic, { label: string; hint: string }> = {
  daily_briefing: { label: "Daily CS2 briefing", hint: "Official updates, pro fixtures and results, new tools and a training suggestion, once a day at your chosen hour. Skipped on days with nothing new." },
  training_reminder: { label: "Training reminder", hint: "At your chosen time, only on days you have not trained yet. Never more than once a day." },
  match_reminder: { label: "Match reminders", hint: "Before a match of a team you follow on the esports pages. Once per match." },
  price_alert: { label: "Price alerts", hint: "When a skin price alert you created is triggered." },
  team_event: { label: "Followed team news", hint: "Results and schedule changes for teams you follow." },
  tournament_event: { label: "Followed tournament news", hint: "Start and results of tournaments you follow." },
};

export type TopicChannels = Record<Channel, boolean>;
const OFF: TopicChannels = { inApp: false, email: false, push: false };

/**
 * Defaults when the user has never saved this topic. Everything is opt-in, with one exception: a price alert the
 * user created themselves shows in-app (the dashboard), because creating the alert is the opt-in.
 */
export function defaultTopicChannels(topic: Topic): TopicChannels {
  return topic === "price_alert" ? { ...OFF, inApp: true } : { ...OFF };
}

export const BRIEFING_SUBJECTS = ["updates", "fixtures", "results", "training", "tools", "favorites"] as const;
export type BriefingSubject = (typeof BRIEFING_SUBJECTS)[number];
export const BRIEFING_SUBJECT_LABEL: Record<BriefingSubject, string> = {
  updates: "Official CS2 updates", fixtures: "Pro matches (next 36 hours)", results: "Results (last 36 hours)", training: "Training suggestion", tools: "New CS2Police tools", favorites: "Teams and tournaments you follow",
};

export const LEAD_MIN = 5;
export const LEAD_MAX = 180;

/* ──────────────────────────── Time zones ──────────────────────────── */

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length < 1 || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

export type LocalParts = { day: string; hour: number; minute: number; minutesOfDay: number };

/** Calendar day (YYYY-MM-DD) and wall-clock time of `at` in time zone `tz` (falls back to UTC if invalid). */
export function localParts(at: Date, tz: string): LocalParts {
  const zone = isValidTimeZone(tz) ? tz : "UTC";
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour, minute, minutesOfDay: hour * 60 + minute };
}

/** UTC instant of local midnight that starts `at`'s local day in `tz` (DST-safe to within the hour change). */
export function localDayStart(at: Date, tz: string): Date {
  const p = localParts(at, tz);
  // Walk back the elapsed local minutes, then correct for a DST jump inside that span.
  let guess = new Date(at.getTime() - p.minutesOfDay * 60_000 - at.getUTCSeconds() * 1000 - at.getUTCMilliseconds());
  for (let i = 0; i < 2; i++) {
    const q = localParts(guess, tz);
    if (q.day === p.day && q.minutesOfDay === 0) break;
    const diff = q.day === p.day ? q.minutesOfDay : q.day < p.day ? q.minutesOfDay - 1440 : q.minutesOfDay + 1440;
    guess = new Date(guess.getTime() - diff * 60_000);
  }
  return guess;
}

export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export function parseTime(hhmm: string): number | null {
  const m = TIME_RE.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Reminder windows: a scheduled send is due from its local time until this many minutes later (then skipped for the day). */
export const SEND_WINDOW_MIN = 180;

/** True when local wall-clock `now` is inside [target, target + window) on the same local day. */
export function inLocalWindow(now: Date, tz: string, targetMinutes: number, windowMin = SEND_WINDOW_MIN): boolean {
  const m = localParts(now, tz).minutesOfDay;
  return m >= targetMinutes && m < Math.min(targetMinutes + windowMin, 1440);
}

/** A match reminder is due when the match starts within the lead time and has not started yet. */
export function matchReminderDue(scheduledAt: Date, now: Date, leadMinutes: number): boolean {
  const ms = scheduledAt.getTime() - now.getTime();
  return ms > 0 && ms <= leadMinutes * 60_000;
}
