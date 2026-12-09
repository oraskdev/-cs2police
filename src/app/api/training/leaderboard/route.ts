import { fail, json, route } from "@/lib/http";
import { getAuth } from "@/lib/session";
import { can } from "@/lib/rbac";
import { BOARD_IDS, BOARDS, type BoardId } from "@/lib/training/leaderboard";
import { leaderboard } from "@/lib/training/server";

/** Public weekly board for one format. Lists opted-in users only, by Steam persona name. */
export const GET = route(async (req) => {
  const board = new URL(req.url).searchParams.get("board") ?? "reaction";
  if (!(BOARD_IDS as string[]).includes(board)) return fail(400, "Unknown leaderboard.", "validation");
  const [lb, auth] = await Promise.all([leaderboard(board as BoardId), getAuth()]);
  return json({ board, label: BOARDS[board as BoardId].label, week: lb.week, entries: lb.entries, canModerate: !!auth && can(auth.user.role, "users.moderate") });
});
