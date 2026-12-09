import { z } from "zod";
import { body, json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { setProfile } from "@/lib/training/server";
import { WEEKLY_GOAL_MAX, WEEKLY_GOAL_MIN } from "@/lib/training/stats";

const S = z.object({ leaderboardOptIn: z.boolean().optional(), weeklyGoal: z.number().int().min(WEEKLY_GOAL_MIN).max(WEEKLY_GOAL_MAX).optional() }).strict();

/** Opt in to / out of the weekly leaderboard, or change the weekly session goal. */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const b = await body(req, S);
  return json({ profile: await setProfile(user.id, b) });
});
