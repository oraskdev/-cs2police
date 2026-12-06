/** Demo bookmarks: tick <-> time conversion, sorting, export and safe import. */

export const BOOKMARKS_KEY = "cs2p:bookmarks";
export const DEFAULT_TICK_RATE = 64;
export const MAX_BOOKMARKS = 500;

export const CATEGORIES = [
  { id: "review", label: "Review" },
  { id: "clip", label: "Clip" },
  { id: "report", label: "Report evidence" },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]["id"];

export type Bookmark = {
  id: string;
  /** Round number, or null when not recorded. */
  round: number | null;
  tick: number;
  player: string;
  note: string;
  category: CategoryId;
};

export type BookmarkFile = { version: 1; demoName: string; tickRate: number; bookmarks: Bookmark[] };

export const EMPTY_FILE: BookmarkFile = { version: 1, demoName: "", tickRate: DEFAULT_TICK_RATE, bookmarks: [] };

/** Playback commands that exist in CS2 (checked against the CS2 command dump). */
export const DEMO_COMMANDS_REF: { command: string; does: string }[] = [
  { command: "playdemo <name>", does: "Play a recorded demo file (.dem)." },
  { command: "demoui", does: "Show or hide the demo playback interface." },
  { command: "demo_gototick <tick>", does: "Skip to a tick in the demo." },
  { command: "demo_pause", does: "Pause demo playback." },
  { command: "demo_resume", does: "Resume demo playback." },
  { command: "demo_togglepause", does: "Toggle between paused and playing." },
  { command: "demo_timescale <speed>", does: "Set the replay speed, for example 0.5 for half speed or 2 for double." },
  { command: "demo_info", does: "Print information about the demo that is currently playing." },
];

export function clampTickRate(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_TICK_RATE;
  return Math.min(1024, Math.max(1, Math.round(n)));
}

export function tickToSeconds(tick: number, tickRate: number): number {
  return tick / clampTickRate(tickRate);
}

export function secondsToTick(seconds: number, tickRate: number): number {
  return Math.max(0, Math.round(seconds * clampTickRate(tickRate)));
}

/** 75 -> "1:15", 3725 -> "1:02:05". Fractions of a second are dropped. */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Parses "mm:ss", "h:mm:ss" (seconds may have decimals). Returns null when it is not a time. */
export function parseTime(input: string): number | null {
  const m = /^(?:(\d{1,3}):)?(\d{1,4}):(\d{1,2}(?:\.\d+)?)$/.exec(input.trim());
  if (!m) return null;
  const sec = Number(m[3]);
  const min = Number(m[2]);
  if (sec >= 60 || (m[1] !== undefined && min >= 60)) return null;
  return (m[1] ? Number(m[1]) * 3600 : 0) + min * 60 + sec;
}

export type TickParse = { ok: true; tick: number; from: "tick" | "time" } | { ok: false; error: string };

/** Accepts a whole-number tick ("12800") or a time since the start of the demo ("3:20"). */
export function parseTickOrTime(input: string, tickRate: number): TickParse {
  const v = input.trim();
  if (v === "") return { ok: false, error: "Enter a tick number or a time such as 3:20." };
  if (/^\d{1,9}$/.test(v)) return { ok: true, tick: Number(v), from: "tick" };
  const t = parseTime(v);
  if (t === null) return { ok: false, error: "Use a whole tick number (12800) or a time written as mm:ss (3:20)." };
  const tick = secondsToTick(t, tickRate);
  if (tick > 999_999_999) return { ok: false, error: "That time is too large." };
  return { ok: true, tick, from: "time" };
}

export function gotoCommand(tick: number): string {
  return `demo_gototick ${Math.max(0, Math.trunc(tick))}`;
}

export function sortBookmarks(list: Bookmark[]): Bookmark[] {
  return [...list].sort((a, b) => a.tick - b.tick || (a.round ?? 0) - (b.round ?? 0) || a.id.localeCompare(b.id));
}

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, max) : "");

export function makeBookmark(input: { round: number | null; tick: number; player: string; note: string; category: CategoryId }, id: string): Bookmark {
  const round = input.round !== null && Number.isFinite(input.round) && input.round >= 1 && input.round <= 99 ? Math.trunc(input.round) : null;
  return { id, round, tick: Math.max(0, Math.trunc(input.tick)), player: clean(input.player, 64), note: clean(input.note, 280), category: input.category };
}

/** Plain-text timeline for pasting into a report. States facts the user wrote; adds no judgement. */
export function exportText(file: BookmarkFile): string {
  const rate = clampTickRate(file.tickRate);
  const lines = [
    `Demo: ${file.demoName || "(unnamed)"}`,
    `Tick rate: ${rate}`,
    `Bookmarks: ${file.bookmarks.length}`,
    "",
  ];
  for (const b of sortBookmarks(file.bookmarks)) {
    const parts = [
      b.round !== null ? `Round ${b.round}` : null,
      `tick ${b.tick}`,
      `${formatTime(tickToSeconds(b.tick, rate))} into the demo`,
      `[${categoryLabel(b.category)}]`,
      b.player ? `player: ${b.player}` : null,
    ].filter(Boolean);
    lines.push(`- ${parts.join(" | ")}`);
    if (b.note) lines.push(`  ${b.note}`);
    lines.push(`  ${gotoCommand(b.tick)}`);
  }
  return lines.join("\n");
}

export function serialize(file: BookmarkFile): string {
  return JSON.stringify({ ...file, tickRate: clampTickRate(file.tickRate), bookmarks: sortBookmarks(file.bookmarks) }, null, 2);
}

export type ImportResult = { ok: true; file: BookmarkFile; skipped: number } | { ok: false; error: string };

/** Validates untrusted JSON (a previous export or localStorage) and keeps only well-formed bookmarks. */
export function parseImport(json: string): ImportResult {
  let data: unknown;
  try { data = JSON.parse(json); } catch { return { ok: false, error: "That is not valid JSON." }; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "Expected a bookmarks export object." };
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.bookmarks)) return { ok: false, error: "The file has no bookmarks list." };
  const ids = new Set<string>();
  const out: Bookmark[] = [];
  let skipped = 0;
  for (const raw of d.bookmarks) {
    if (out.length >= MAX_BOOKMARKS) { skipped++; continue; }
    const r = raw as Record<string, unknown> | null;
    const tick = r && typeof r.tick === "number" ? r.tick : NaN;
    const cat = CATEGORIES.find((c) => c.id === r?.category)?.id;
    if (!r || !Number.isFinite(tick) || tick < 0 || tick > 999_999_999 || !cat) { skipped++; continue; }
    let id = clean(r.id, 40) || `b${out.length + 1}`;
    while (ids.has(id)) id = `${id}x`;
    ids.add(id);
    out.push(makeBookmark({ round: typeof r.round === "number" ? r.round : null, tick, player: clean(r.player, 64), note: clean(r.note, 280), category: cat }, id));
  }
  return {
    ok: true,
    skipped,
    file: { version: 1, demoName: clean(d.demoName, 120), tickRate: clampTickRate(typeof d.tickRate === "number" ? d.tickRate : DEFAULT_TICK_RATE), bookmarks: sortBookmarks(out) },
  };
}
