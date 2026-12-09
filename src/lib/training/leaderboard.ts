import { LOWER_IS_BETTER, type TrainingKind } from "./kinds";

/**
 * Weekly opt-in leaderboards. Each board compares like with like: one kind, one fixed format.
 * Only users who switched the leaderboard on appear, and only under their Steam persona name.
 */
export const BOARDS = {
  reaction: { label: "Reaction time (average of 5)", kind: "reaction", match: () => true },
  aim: { label: "Aim trainer: 30 s Gridshot-style, medium targets, pointer", kind: "aim", match: (d: Record<string, unknown>) => d.mode === "gridshot" && d.duration === 30 && d.size === "medium" && d.input === "pointer" },
  recoil: { label: "Recoil control: Normal difficulty, any pattern", kind: "recoil", match: (d: Record<string, unknown>) => d.difficulty === "normal" },
  spray: { label: "Spray pattern trace: Normal difficulty, any pattern", kind: "spray", match: (d: Record<string, unknown>) => d.difficulty === "normal" },
} satisfies Record<string, { label: string; kind: TrainingKind; match: (d: Record<string, unknown>) => boolean }>;

export type BoardId = keyof typeof BOARDS;
export const BOARD_IDS = Object.keys(BOARDS) as BoardId[];
export const BOARD_SIZE = 50;

export type BoardRow = { id: string; userId: string; score: number; detail: unknown; createdAt: Date; hiddenAt: Date | null; optedIn: boolean; name: string };
export type BoardEntry = { rank: number; resultId: string; name: string; score: number; at: string };

/**
 * Best result per user for the board, best first. Rows from users who have not opted in, rows hidden by
 * staff and rows that do not match the board's format are excluded. Ties go to the earlier result.
 */
export function rankBoard(board: BoardId, rows: readonly BoardRow[], size = BOARD_SIZE): BoardEntry[] {
  const def = BOARDS[board];
  const lower = LOWER_IS_BETTER[def.kind];
  const best = new Map<string, BoardRow>();
  for (const r of rows) {
    if (!r.optedIn || r.hiddenAt) continue;
    const d = r.detail && typeof r.detail === "object" ? (r.detail as Record<string, unknown>) : {};
    if (!def.match(d)) continue;
    const cur = best.get(r.userId);
    const isBetter = !cur || (lower ? r.score < cur.score : r.score > cur.score) || (r.score === cur.score && r.createdAt < cur.createdAt);
    if (isBetter) best.set(r.userId, r);
  }
  return [...best.values()]
    .sort((a, b) => (lower ? a.score - b.score : b.score - a.score) || +a.createdAt - +b.createdAt)
    .slice(0, size)
    .map((r, i) => ({ rank: i + 1, resultId: r.id, name: r.name, score: r.score, at: r.createdAt.toISOString().slice(0, 10) }));
}
