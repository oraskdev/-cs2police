/** Client-safe constants for the community config library. */
export const LIBRARY_TYPES = ["crosshair", "viewmodel", "autoexec", "binds", "buybinds", "launch", "radar", "audio", "sensitivity"] as const;
export type LibraryType = (typeof LIBRARY_TYPES)[number];
export const TYPE_LABEL: Record<LibraryType, string> = {
  crosshair: "Crosshair", viewmodel: "Viewmodel", autoexec: "Autoexec", binds: "Binds", buybinds: "Buy binds",
  launch: "Launch options", radar: "Radar", audio: "Audio", sensitivity: "Sensitivity",
};
export const isLibraryType = (s: unknown): s is LibraryType => typeof s === "string" && (LIBRARY_TYPES as readonly string[]).includes(s);

export const LIBRARY_STATUSES = ["pending", "approved", "rejected", "unpublished", "removed"] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];
export const STATUS_LABEL: Record<LibraryStatus, string> = {
  pending: "Waiting for review", approved: "Published", rejected: "Rejected", unpublished: "Unpublished by you", removed: "Removed by moderators",
};
/** Statuses that block a duplicate from being published (the original is live or about to be). */
export const LIVE_STATUSES = ["pending", "approved"] as const;

export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 1000;
/** Descriptions at least this long make a page useful enough to index (or a rendered crosshair preview). */
export const INDEX_DESCRIPTION_MIN = 80;
export const TEXT_MAX_BYTES = 8 * 1024;
export const TEXT_MAX_LINES = 400;
export const ALIAS_REVIEW = 40;
export const ALIAS_MAX = 100;
/** The public average appears only from this many real ratings. */
export const LIBRARY_RATING_MIN = 3;
export const REPORT_REASONS = ["cheat", "malicious", "stolen", "spam", "offensive", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_LABEL: Record<ReportReason, string> = {
  cheat: "Cheat or prohibited automation", malicious: "Malicious or harmful commands", stolen: "Copied without credit",
  spam: "Spam or advertising", offensive: "Offensive content", other: "Something else",
};

