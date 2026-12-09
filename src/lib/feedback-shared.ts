/**
 * Community feedback: constants and pure helpers shared by the server, the admin area and client components.
 * Nothing in this file touches the database.
 */

export const FEEDBACK_STATUSES = ["pending", "approved", "planned", "in_progress", "shipped", "declined", "spam"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** Statuses that appear on the public roadmap. `pending`, `declined` and `spam` are never public. */
export const PUBLIC_STATUSES = ["approved", "planned", "in_progress", "shipped"] as const satisfies readonly FeedbackStatus[];
/** Only items that are still open for prioritisation can be voted on. */
export const VOTABLE_STATUSES = ["approved", "planned"] as const satisfies readonly FeedbackStatus[];

export const STATUS_LABEL: Record<FeedbackStatus, string> = {
  pending: "Waiting for review",
  approved: "Open for votes",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
  declined: "Not planned",
  spam: "Not planned",
};

export const TITLE_MIN = 8;
export const TITLE_MAX = 120;
export const BODY_MIN = 20;
export const BODY_MAX = 2000;
export const STAFF_NOTE_MAX = 1000;

/** A tool's average rating is shown only once at least this many different people have rated it. */
export const RATING_MIN_COUNT = 5;

/** Contexts where the optional "how useful was this?" prompt may be answered. */
export const SURVEY_CONTEXTS = ["feedback", "roadmap"] as const;
export type SurveyContext = (typeof SURVEY_CONTEXTS)[number];

export const isPublicStatus = (s: string): boolean => (PUBLIC_STATUSES as readonly string[]).includes(s);
export const isVotableStatus = (s: string): boolean => (VOTABLE_STATUSES as readonly string[]).includes(s);

/**
 * Plain text only: removes HTML tags and control characters, collapses runs of spaces and blank lines.
 * Output is still rendered as text (React escapes it); this keeps stored content clean for exports and email.
 */
export function cleanText(input: string, multiline = true): string {
  let s = String(input ?? "");
  s = s.replace(/<!--[\s\S]*?-->/g, " ").replace(/<\/?[a-zA-Z!][^>]*>/g, " "); // comments and tags
  s = s.replace(/[<>]/g, ""); // stray angle brackets
  s = s.replace(/\r\n?/g, "\n");
  s = s.replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "");
  if (!multiline) s = s.replace(/\s+/g, " ");
  else s = s.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n");
  return s.trim();
}

/** The figure shown publicly for a tool. `average`/`count` are null until RATING_MIN_COUNT real ratings exist. */
export type RatingSummary = { enough: boolean; average: number | null; count: number | null; mine: number | null };

export function summarizeRatings(stars: { count: number; sum: number }, mine: number | null): RatingSummary {
  const enough = stars.count >= RATING_MIN_COUNT;
  return { enough, average: enough ? Math.round((stars.sum / stars.count) * 10) / 10 : null, count: enough ? stars.count : null, mine };
}
