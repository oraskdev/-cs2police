import { completedSetDays } from "./daily";
import { calloutsAnswered, improvedPersonalBest, streaks, trainingDays, utcDay, type Rec } from "./stats";

/**
 * Achievements reward practice only. There is deliberately no achievement for reporting, looking up,
 * watching or "targeting" players, and none must ever be added.
 */
export const ACHIEVEMENTS = [
  { key: "first_session", title: "First session", description: "Record your first training result." },
  { key: "streak_3", title: "Three-day streak", description: "Train on three UTC days in a row." },
  { key: "streak_7", title: "Seven-day streak", description: "Train on seven UTC days in a row." },
  { key: "streak_30", title: "Thirty-day streak", description: "Train on thirty UTC days in a row." },
  { key: "personal_best", title: "New personal best", description: "Beat one of your own earlier personal bests." },
  { key: "callouts_100", title: "100 callouts", description: "Answer 100 callout quiz questions in total." },
  { key: "first_config", title: "First saved config", description: "Save a configuration from any tool to your account (signed-in users only)." },
  { key: "daily_set", title: "Daily set complete", description: "Finish all four daily challenges on the same UTC day." },
] as const;

export type AchievementKey = (typeof ACHIEVEMENTS)[number]["key"];
export const ACHIEVEMENT_KEYS = ACHIEVEMENTS.map((a) => a.key) as AchievementKey[];

export type AchievementContext = { hasSavedConfig?: boolean; today?: string };

/** Every achievement the history earns. Pure, so it runs the same in the browser and on the server. */
export function earnedAchievements(recs: readonly Rec[], ctx: AchievementContext = {}): AchievementKey[] {
  const out: AchievementKey[] = [];
  if (recs.length > 0) out.push("first_session");
  const s = streaks(trainingDays(recs), ctx.today ?? utcDay(Date.now()));
  if (s.longest >= 3) out.push("streak_3");
  if (s.longest >= 7) out.push("streak_7");
  if (s.longest >= 30) out.push("streak_30");
  if (improvedPersonalBest(recs)) out.push("personal_best");
  if (calloutsAnswered(recs) >= 100) out.push("callouts_100");
  if (ctx.hasSavedConfig) out.push("first_config");
  if (completedSetDays(recs, "easy").length > 0) out.push("daily_set");
  return out;
}
