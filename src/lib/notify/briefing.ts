import { db } from "../db";
import { env } from "../env";
import { toViews, type MatchView } from "../esports/data";
import { dailySet } from "../training/daily";
import { streaks, utcDay } from "../training/stats";
import { KIND_LABEL, type TrainingKind } from "../training/kinds";
import { LIVE_TOOLS } from "@/tools/registry";
import { BRIEFING_SUBJECTS, BRIEFING_SUBJECT_LABEL, type BriefingSubject } from "./shared";

/**
 * Daily briefing email. Built from the same stored sources as the /briefing page (official Steam posts for app 730,
 * PandaScore fixtures and results, the tool registry, the daily drill set) plus the user's own follows and training
 * history. Never calls a provider while building; never invents content. Links go to the original sources.
 */

export const BRIEFING_WINDOW_H = 24;

/** Shared, user-independent inputs, loaded once per job run. */
export type BriefingSources = {
  now: Date;
  posts: { title: string; url: string; publishedAt: Date | null }[];
  upcoming: MatchView[];
  results: MatchView[];
  tools: { slug: string; name: string; updated: string }[];
};

export async function loadBriefingSources(now = new Date()): Promise<BriefingSources> {
  const t = now.getTime();
  const since = new Date(t - BRIEFING_WINDOW_H * 3600_000);
  const [posts, upRows, resRows] = await Promise.all([
    db.sourceItem.findMany({ where: { feed: "steam_730", publishedAt: { gte: since } }, orderBy: { publishedAt: "desc" }, take: 5, select: { title: true, url: true, publishedAt: true } }),
    db.esportsMatch.findMany({ where: { status: { in: ["not_started", "running"] }, scheduledAt: { gte: new Date(t - 3600_000), lte: new Date(t + BRIEFING_WINDOW_H * 3600_000) } }, orderBy: { scheduledAt: "asc" }, take: 60 }),
    db.esportsMatch.findMany({ where: { status: "finished", scheduledAt: { gte: since, lte: now } }, orderBy: { scheduledAt: "desc" }, take: 60 }),
  ]);
  const [upcoming, results] = await Promise.all([toViews(upRows), toViews(resRows)]);
  const yesterday = utcDay(t - 86400_000);
  const tools = LIVE_TOOLS.filter((x) => x.updated >= yesterday).sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 5).map((x) => ({ slug: x.slug, name: x.name, updated: x.updated }));
  return { now, posts, upcoming, results, tools };
}

export type BriefingSection = { id: BriefingSubject; title: string; lines: string[] };
export type Briefing = { subject: string; sections: BriefingSection[]; hasNews: boolean; text: string; summary: string };

const vs = (m: MatchView) => (m.opponents.length === 2 ? `${m.opponents[0].name} vs ${m.opponents[1].name}` : m.name);
const hasTeam = (m: MatchView, ids: Set<number>) => m.opponents.some((o) => ids.has(o.id));

export function formatLocal(iso: string | null, tz: string): string {
  if (!iso) return "time TBC";
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }).format(new Date(iso));
  } catch { return `${iso.slice(11, 16)} UTC`; }
}

export type BriefingPersonal = {
  timezone: string;
  subjects: readonly string[];
  followedTeams: number[];
  followedTournaments: number[];
  /** UTC training days of this user (for the streak and a personal drill pick). */
  trainingDays: string[];
  /** Kinds trained in the last 7 days. */
  recentKinds: string[];
};

/** Pure: builds the briefing text for one user. `hasNews` is false when every news section is empty. */
export function buildBriefing(src: BriefingSources, p: BriefingPersonal): Briefing {
  const want = new Set(p.subjects.filter((s): s is BriefingSubject => (BRIEFING_SUBJECTS as readonly string[]).includes(s)));
  const o = env.origin;
  const sections: BriefingSection[] = [];
  const teamIds = new Set(p.followedTeams);
  const tourIds = new Set(p.followedTournaments);

  if (want.has("favorites") && (teamIds.size || tourIds.size)) {
    const lines = [
      ...src.upcoming.filter((m) => hasTeam(m, teamIds) || (m.tournament.id !== null && tourIds.has(m.tournament.id))).slice(0, 8).map((m) => `${vs(m)} · ${m.status === "running" ? "live now" : formatLocal(m.at, p.timezone)}${m.tournament.name ? ` · ${m.tournament.name}` : ""}`),
      ...src.results.filter((m) => hasTeam(m, teamIds) || (m.tournament.id !== null && tourIds.has(m.tournament.id))).slice(0, 8).map((m) => `Result: ${m.opponents.map((x) => `${x.name} ${x.score ?? "–"}`).join(" : ")}${m.tournament.name ? ` · ${m.tournament.name}` : ""}`),
    ];
    if (lines.length) sections.push({ id: "favorites", title: BRIEFING_SUBJECT_LABEL.favorites, lines });
  }
  if (want.has("updates") && src.posts.length) {
    sections.push({ id: "updates", title: BRIEFING_SUBJECT_LABEL.updates, lines: src.posts.map((x) => `${x.title} (Valve, ${x.publishedAt?.toISOString().slice(0, 10) ?? "date unknown"}): ${x.url}`) });
  }
  if (want.has("fixtures") && src.upcoming.length) {
    sections.push({ id: "fixtures", title: "Pro matches in the next 24 hours", lines: [...src.upcoming.slice(0, 8).map((m) => `${vs(m)} · ${m.status === "running" ? "live now" : formatLocal(m.at, p.timezone)}${m.tournament.name ? ` · ${m.tournament.name}` : ""}`), `Full schedule (data: PandaScore): ${o}/esports`] });
  }
  if (want.has("results") && src.results.length) {
    sections.push({ id: "results", title: "Results from the last 24 hours", lines: src.results.slice(0, 8).map((m) => `${m.opponents.map((x) => `${x.name} ${x.score ?? "–"}`).join(" : ")}${m.tournament.name ? ` · ${m.tournament.name}` : ""}`) });
  }
  if (want.has("tools") && src.tools.length) {
    sections.push({ id: "tools", title: BRIEFING_SUBJECT_LABEL.tools, lines: src.tools.map((t) => `${t.name}: ${o}/${t.slug}`) });
  }
  const hasNews = sections.length > 0;

  if (want.has("training")) {
    const today = utcDay(src.now);
    const st = streaks(p.trainingDays, today);
    const drills = dailySet(today);
    // Personal pick: a drill of a kind the user has not trained in the last week, else the first of the day.
    const pick = drills.find((d) => !p.recentKinds.includes(d.kind)) ?? drills[0];
    const streakLine = st.trainedToday ? `You have already trained today; your streak is ${st.current} day${st.current === 1 ? "" : "s"}.`
      : st.current > 0 ? `Your training streak is ${st.current} day${st.current === 1 ? "" : "s"}: one drill today keeps it going.`
      : "No active streak: one drill today starts a new one.";
    sections.push({ id: "training", title: "Your training suggestion", lines: [`${pick.title} (${KIND_LABEL[pick.kind as TrainingKind] ?? pick.kind}): ${pick.task} ${o}${pick.href}`, streakLine] });
  }

  const date = new Intl.DateTimeFormat("en-GB", { timeZone: p.timezone, day: "numeric", month: "short" }).format(src.now);
  const subject = `Your CS2 briefing for ${date}`;
  const text = [
    "Here is today in Counter-Strike 2, from the sources you chose. Official updates link to Valve's own posts.",
    `${o}/briefing`,
    ...sections.map((s) => `${s.title.toUpperCase()}\n${s.lines.map((l) => `• ${l}`).join("\n")}`),
  ].join("\n\n");
  const summary = sections.filter((s) => s.id !== "training").map((s) => `${s.title}: ${s.lines.length}`).join(" · ") || "Today's training suggestion";
  return { subject, sections, hasNews, text, summary };
}
