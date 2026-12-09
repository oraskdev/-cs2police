import { db } from "../db";
import { streaks, utcDay } from "../training/stats";
import { toViews } from "../esports/data";
import { buildBriefing, formatLocal, loadBriefingSources, type BriefingSources } from "./briefing";
import { notifyUser, type NotifyResult } from "./deliver";
import { claimDispatch, existingKeys, finishDispatch } from "./dispatch";
import { DEFAULT_SETTINGS, usersWantingTopic } from "./prefs";
import { LEAD_MAX, inLocalWindow, localDayStart, localParts, matchReminderDue, parseTime } from "./shared";

/**
 * Scheduled notification jobs. Each run is cheap when nothing is due, sends at most PER_RUN notifications (the rest
 * are picked up by the next run), and claims an idempotency key before sending, so a user never gets the same
 * briefing / reminder twice even with overlapping or repeated runs.
 */
export const PER_RUN = 200;

const only = (ids: string[], subset?: string[]) => (subset ? ids.filter((i) => subset.includes(i)) : ids);

type Settings = typeof DEFAULT_SETTINGS & { userId: string };

async function settingsMap(userIds: string[]): Promise<Map<string, Settings>> {
  const rows = userIds.length ? await db.notificationSetting.findMany({ where: { userId: { in: userIds } } }) : [];
  const m = new Map<string, Settings>();
  for (const id of userIds) m.set(id, rows.find((r) => r.userId === id) ?? { userId: id, ...DEFAULT_SETTINGS });
  return m;
}

function outcome(r: NotifyResult): { status: "SENT" | "SKIPPED" | "FAILED"; detail: string } {
  const detail = `inApp=${r.inApp} email=${r.email} push=${r.push === "OFF" ? "OFF" : `${r.push.sent}/${r.push.sent + r.push.failed}`}`;
  if (r.delivered) return { status: "SENT", detail };
  // Nothing went out and a channel actually failed: let a later run retry.
  if (r.email === "FAILED" || (r.push !== "OFF" && r.push.failed > 0)) return { status: "FAILED", detail };
  return { status: "SKIPPED", detail };
}

/* ───────────────────────── Daily briefing ───────────────────────── */

/** `opts.userIds` limits a run to some accounts (targeted re-runs and tests); the scheduled job passes nothing. */
export async function runBriefingJob(now = new Date(), opts: { sources?: BriefingSources; userIds?: string[] } = {}) {
  const ids = only(await usersWantingTopic("daily_briefing"), opts.userIds);
  const settings = await settingsMap(ids);
  const due: { userId: string; key: string; tz: string; subjects: string[] }[] = [];
  for (const id of ids) {
    const s = settings.get(id)!;
    if (!inLocalWindow(now, s.timezone, s.briefingHour * 60)) continue;
    due.push({ userId: id, key: `briefing:${id}:${localParts(now, s.timezone).day}`, tz: s.timezone, subjects: s.briefingSubjects });
  }
  const done = await existingKeys(due.map((d) => d.key));
  const todo = due.filter((d) => !done.has(d.key)).slice(0, PER_RUN);
  if (!todo.length) return { candidates: ids.length, due: due.length, sent: 0, skipped: 0, failed: 0 };

  const src = opts.sources ?? (await loadBriefingSources(now));
  let sent = 0, skipped = 0, failed = 0;
  for (const d of todo) {
    if (!(await claimDispatch(d.key, d.userId, "daily_briefing"))) continue;
    try {
      const [follows, recs] = await Promise.all([
        db.esportsFollow.findMany({ where: { userId: d.userId }, select: { kind: true, refId: true } }),
        db.trainingResult.findMany({ where: { userId: d.userId, createdAt: { gte: new Date(now.getTime() - 400 * 86400_000) } }, select: { kind: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 3000 }),
      ]);
      const weekAgo = now.getTime() - 7 * 86400_000;
      const b = buildBriefing(src, {
        timezone: d.tz, subjects: d.subjects,
        followedTeams: follows.filter((f) => f.kind === "team").map((f) => f.refId),
        followedTournaments: follows.filter((f) => f.kind === "tournament").map((f) => f.refId),
        trainingDays: [...new Set(recs.map((r) => utcDay(r.createdAt)))],
        recentKinds: [...new Set(recs.filter((r) => r.createdAt.getTime() >= weekAgo).map((r) => r.kind))],
      });
      if (!b.hasNews) { await finishDispatch(d.key, "SKIPPED", "nothing new"); skipped++; continue; }
      const r = await notifyUser(d.userId, "daily_briefing", { subject: b.subject, body: b.summary, url: "/briefing", emailText: b.text, tag: "daily_briefing" });
      const o = outcome(r);
      await finishDispatch(d.key, o.status, o.detail);
      if (o.status === "SENT") sent++; else if (o.status === "FAILED") failed++; else skipped++;
    } catch (e) {
      await finishDispatch(d.key, "FAILED", e instanceof Error ? e.message : String(e));
      failed++;
    }
  }
  return { candidates: ids.length, due: due.length, sent, skipped, failed };
}

/* ───────────────────────── Training reminder ───────────────────────── */

export function trainingReminderText(current: number): { subject: string; body: string } {
  if (current > 0) {
    return {
      subject: `Keep your ${current}-day training streak going`,
      body: `You have trained ${current} day${current === 1 ? "" : "s"} in a row. One short drill today keeps the streak alive: today's four drills take about ten minutes.`,
    };
  }
  return { subject: "Time for today's CS2 training", body: "You have not trained yet today. One short drill starts a new streak: today's four drills take about ten minutes." };
}

export async function runTrainingReminderJob(now = new Date(), opts: { userIds?: string[] } = {}) {
  const ids = only(await usersWantingTopic("training_reminder"), opts.userIds);
  const settings = await settingsMap(ids);
  const due: { userId: string; key: string; tz: string }[] = [];
  for (const id of ids) {
    const s = settings.get(id)!;
    const target = parseTime(s.trainingTime);
    if (target === null || !inLocalWindow(now, s.timezone, target)) continue;
    due.push({ userId: id, key: `training:${id}:${localParts(now, s.timezone).day}`, tz: s.timezone });
  }
  const done = await existingKeys(due.map((d) => d.key));
  const todo = due.filter((d) => !done.has(d.key)).slice(0, PER_RUN);
  let sent = 0, skipped = 0, failed = 0;
  for (const d of todo) {
    if (!(await claimDispatch(d.key, d.userId, "training_reminder"))) continue;
    try {
      // "Today" is the user's own local day.
      const trainedToday = await db.trainingResult.count({ where: { userId: d.userId, createdAt: { gte: localDayStart(now, d.tz) } } });
      if (trainedToday > 0) { await finishDispatch(d.key, "SKIPPED", "already trained today"); skipped++; continue; }
      const recs = await db.trainingResult.findMany({ where: { userId: d.userId, createdAt: { gte: new Date(now.getTime() - 400 * 86400_000) } }, select: { createdAt: true }, take: 3000, orderBy: { createdAt: "desc" } });
      const st = streaks(recs.map((r) => utcDay(r.createdAt)), utcDay(now));
      const t = trainingReminderText(st.current);
      const r = await notifyUser(d.userId, "training_reminder", { ...t, url: "/training", tag: "training_reminder" });
      const o = outcome(r);
      await finishDispatch(d.key, o.status, o.detail);
      if (o.status === "SENT") sent++; else if (o.status === "FAILED") failed++; else skipped++;
    } catch (e) {
      await finishDispatch(d.key, "FAILED", e instanceof Error ? e.message : String(e));
      failed++;
    }
  }
  return { candidates: ids.length, due: due.length, sent, skipped, failed };
}

/* ───────────────────────── Match reminders ───────────────────────── */

/** Uses only stored PandaScore rows: no provider call per user or per run. */
export async function runMatchReminderJob(now = new Date()) {
  const matches = await db.esportsMatch.findMany({
    where: { status: "not_started", scheduledAt: { gt: now, lte: new Date(now.getTime() + LEAD_MAX * 60_000) } },
    orderBy: { scheduledAt: "asc" },
    take: 300,
  });
  if (!matches.length) return { matches: 0, sent: 0, skipped: 0, failed: 0 };
  const teamIds = [...new Set(matches.flatMap((m) => m.teamIds))];
  const wanting = new Set(await usersWantingTopic("match_reminder"));
  const follows = teamIds.length && wanting.size ? await db.esportsFollow.findMany({ where: { kind: "team", refId: { in: teamIds }, userId: { in: [...wanting] } }, select: { userId: true, refId: true } }) : [];
  if (!follows.length) return { matches: matches.length, sent: 0, skipped: 0, failed: 0 };
  const settings = await settingsMap([...new Set(follows.map((f) => f.userId))]);

  const due: { userId: string; key: string; match: (typeof matches)[number] }[] = [];
  for (const m of matches) {
    const users = new Set(follows.filter((f) => m.teamIds.includes(f.refId)).map((f) => f.userId));
    for (const u of users) {
      const s = settings.get(u)!;
      if (m.scheduledAt && matchReminderDue(m.scheduledAt, now, s.matchLeadMinutes)) due.push({ userId: u, key: `match:${u}:${m.id}`, match: m });
    }
  }
  const done = await existingKeys(due.map((d) => d.key));
  const todo = due.filter((d) => !done.has(d.key)).slice(0, PER_RUN);
  let sent = 0, skipped = 0, failed = 0;
  for (const d of todo) {
    if (!(await claimDispatch(d.key, d.userId, "match_reminder"))) continue;
    try {
      const [v] = await toViews([d.match]);
      const names = v.opponents.length === 2 ? `${v.opponents[0].name} vs ${v.opponents[1].name}` : v.name;
      const mins = Math.max(1, Math.round((d.match.scheduledAt!.getTime() - now.getTime()) / 60_000));
      const tz = settings.get(d.userId)!.timezone;
      const team = v.opponents.find((o) => o.href)?.href;
      const r = await notifyUser(d.userId, "match_reminder", {
        subject: `${names} starts in about ${mins} minutes`,
        body: `${names}${v.tournament.name ? ` (${v.tournament.name})` : ""} is scheduled for ${formatLocal(v.at, tz)}. Start times often slip when an earlier match runs long.${v.streams.length ? " Official stream links are on the match page." : ""}`,
        url: team ?? "/esports",
        tag: `match-${d.match.id}`,
      });
      const o = outcome(r);
      await finishDispatch(d.key, o.status, o.detail);
      if (o.status === "SENT") sent++; else if (o.status === "FAILED") failed++; else skipped++;
    } catch (e) {
      await finishDispatch(d.key, "FAILED", e instanceof Error ? e.message : String(e));
      failed++;
    }
  }
  return { matches: matches.length, due: due.length, sent, skipped, failed };
}
