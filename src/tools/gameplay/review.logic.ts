/** Self-assessment gameplay journal: validation, averages, trend and safe import/export. */

export const REVIEWS_KEY = "cs2p:reviews";
export const MAX_REVIEWS = 300;

export const REVIEW_CATEGORIES = [
  { id: "crosshair", label: "Crosshair placement", prompt: "Was my crosshair already at head height where enemies appeared?" },
  { id: "utility", label: "Utility usage", prompt: "Did my grenades have a purpose and land where I intended?" },
  { id: "trading", label: "Trading", prompt: "Was I close enough to trade teammates, and did I get traded?" },
  { id: "communication", label: "Communication", prompt: "Were my calls short, early and accurate?" },
  { id: "economy", label: "Economy decisions", prompt: "Did I buy with the team and avoid breaking the next round’s buy?" },
  { id: "positioning", label: "Positioning", prompt: "Did I hold angles I could escape from and avoid repeating spots?" },
] as const;
export type ReviewCategoryId = (typeof REVIEW_CATEGORIES)[number]["id"];
export type Ratings = Record<ReviewCategoryId, number>;

export type Review = {
  id: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  map: string;
  startSide: "T" | "CT";
  scoreFor: number;
  scoreAgainst: number;
  ratings: Ratings;
  notes: string;
};

/** Where to go next for each category. Slugs are CS2Police tool pages. */
export const SUGGESTIONS: Record<ReviewCategoryId, { text: string; links: { slug: string; label: string }[] }> = {
  crosshair: { text: "Spend ten focused minutes on pre-aiming common angles before your next match, and bookmark the deaths where your crosshair was low or wide.", links: [{ slug: "cs2-aim-trainer", label: "Aim trainer" }, { slug: "cs2-demo-bookmarks", label: "Demo bookmarks" }] },
  utility: { text: "Pick one site and learn the timings: how long fire blocks a choke and how late a defuse can start changes which grenade you throw.", links: [{ slug: "cs2-round-timers", label: "Round and utility timers" }, { slug: "cs2-map-callouts", label: "Map callouts" }] },
  trading: { text: "Bookmark every untraded death in your last demo and note how far the nearest teammate was. Spacing is easier to fix once you can see it.", links: [{ slug: "cs2-demo-bookmarks", label: "Demo bookmarks" }] },
  communication: { text: "Agree on the same names for the same places. Short calls with a callout and a number beat long descriptions.", links: [{ slug: "cs2-map-callouts", label: "Map callouts" }] },
  economy: { text: "Replay the match’s rounds in the economy calculator and check which buys left the team unable to full-buy the following round.", links: [{ slug: "cs2-economy-calculator", label: "Economy calculator" }, { slug: "cs2-buy-round-planner", label: "Buy round planner" }] },
  positioning: { text: "Bookmark the rounds where you died first and write down what information you had. Look for the same position appearing more than once.", links: [{ slug: "cs2-demo-bookmarks", label: "Demo bookmarks" }, { slug: "cs2-map-callouts", label: "Map callouts" }] },
};

const CAT_IDS = REVIEW_CATEGORIES.map((c) => c.id);
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function emptyRatings(value = 3): Ratings {
  return Object.fromEntries(CAT_IDS.map((id) => [id, value])) as Ratings;
}

export type Validation = { ok: true; review: Review } | { ok: false; errors: string[] };

/** Validates and normalises one review from untrusted input (form state, import file, localStorage). */
export function validateReview(raw: unknown, fallbackId: string): Validation {
  const errors: string[] = [];
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (!isIsoDate(r.date)) errors.push("Enter the match date.");
  const map = clean(r.map, 40);
  if (!map) errors.push("Enter the map.");
  const startSide = r.startSide === "T" || r.startSide === "CT" ? r.startSide : null;
  if (!startSide) errors.push("Choose the side you started on.");
  const score = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 99 ? v : null);
  const scoreFor = score(r.scoreFor);
  const scoreAgainst = score(r.scoreAgainst);
  if (scoreFor === null || scoreAgainst === null) errors.push("Enter both scores as whole numbers from 0 to 99.");
  const ratingsIn = (r.ratings && typeof r.ratings === "object" ? r.ratings : {}) as Record<string, unknown>;
  const ratings = {} as Ratings;
  for (const c of REVIEW_CATEGORIES) {
    const v = ratingsIn[c.id];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 5) errors.push(`Rate ${c.label.toLowerCase()} from 1 to 5.`);
    else ratings[c.id] = v;
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, review: { id: clean(r.id, 40) || fallbackId, date: r.date as string, map, startSide: startSide!, scoreFor: scoreFor!, scoreAgainst: scoreAgainst!, ratings, notes: clean(r.notes, 2000) } };
}

export function outcome(r: Pick<Review, "scoreFor" | "scoreAgainst">): "win" | "loss" | "draw" {
  return r.scoreFor > r.scoreAgainst ? "win" : r.scoreFor < r.scoreAgainst ? "loss" : "draw";
}

/** Mean of the six ratings for one review. */
export function overall(r: Review): number {
  return CAT_IDS.reduce((s, id) => s + r.ratings[id], 0) / CAT_IDS.length;
}

/** Oldest first; ties keep insertion order. */
export function sortReviews(list: Review[]): Review[] {
  return list.map((r, i) => ({ r, i })).sort((a, b) => a.r.date.localeCompare(b.r.date) || a.i - b.i).map((x) => x.r);
}

export function categoryAverages(list: Review[]): Record<ReviewCategoryId, number> | null {
  if (list.length === 0) return null;
  const out = {} as Record<ReviewCategoryId, number>;
  for (const id of CAT_IDS) out[id] = list.reduce((s, r) => s + r.ratings[id], 0) / list.length;
  return out;
}

export type Weakest = { id: ReviewCategoryId; label: string; average: number; tiedWith: ReviewCategoryId[] };

/** Lowest self-rated category. Ties are reported rather than hidden; the first in list order is returned. */
export function weakestCategory(list: Review[]): Weakest | null {
  const avg = categoryAverages(list);
  if (!avg) return null;
  const min = Math.min(...CAT_IDS.map((id) => avg[id]));
  const tied = CAT_IDS.filter((id) => Math.abs(avg[id] - min) < 1e-9);
  const id = tied[0];
  return { id, label: REVIEW_CATEGORIES.find((c) => c.id === id)!.label, average: min, tiedWith: tied.slice(1) };
}

export type TrendPoint = { date: string; value: number; map: string };

/** One point per review in date order, for a category or the overall mean. */
export function trendSeries(list: Review[], category: ReviewCategoryId | "overall" = "overall"): TrendPoint[] {
  return sortReviews(list).map((r) => ({ date: r.date, map: r.map, value: category === "overall" ? overall(r) : r.ratings[category] }));
}

export type TrendSummary = { direction: "up" | "down" | "flat"; change: number; recent: number; earlier: number } | null;

/** Compares the mean of the latest `window` reviews with the `window` before them. Needs 2 x window reviews. */
export function trendSummary(points: TrendPoint[], window = 3): TrendSummary {
  if (points.length < window * 2) return null;
  const mean = (xs: TrendPoint[]) => xs.reduce((s, p) => s + p.value, 0) / xs.length;
  const recent = mean(points.slice(-window));
  const earlier = mean(points.slice(-window * 2, -window));
  const change = recent - earlier;
  return { direction: Math.abs(change) < 0.25 ? "flat" : change > 0 ? "up" : "down", change, recent, earlier };
}

export function record(list: Review[]): { wins: number; losses: number; draws: number } {
  const out = { wins: 0, losses: 0, draws: 0 };
  for (const r of list) { const o = outcome(r); if (o === "win") out.wins++; else if (o === "loss") out.losses++; else out.draws++; }
  return out;
}

export function serializeReviews(list: Review[]): string {
  return JSON.stringify({ version: 1, reviews: sortReviews(list) }, null, 2);
}

export type ReviewImport = { ok: true; reviews: Review[]; skipped: number } | { ok: false; error: string };

export function parseReviews(json: string): ReviewImport {
  let data: unknown;
  try { data = JSON.parse(json); } catch { return { ok: false, error: "That is not valid JSON." }; }
  const arr = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>).reviews) ? ((data as Record<string, unknown>).reviews as unknown[]) : null;
  if (!arr) return { ok: false, error: "Expected a reviews export file." };
  const out: Review[] = [];
  const ids = new Set<string>();
  let skipped = 0;
  for (const raw of arr) {
    if (out.length >= MAX_REVIEWS) { skipped++; continue; }
    const v = validateReview(raw, `r${out.length + 1}`);
    if (!v.ok) { skipped++; continue; }
    let id = v.review.id;
    while (ids.has(id)) id = `${id}x`;
    ids.add(id);
    out.push({ ...v.review, id });
  }
  return { ok: true, reviews: sortReviews(out), skipped };
}

/** Coordinates for an SVG line chart on a fixed 1-5 scale. */
export function chartPoints(points: TrendPoint[], width: number, height: number, pad: { l: number; r: number; t: number; b: number }): { x: number; y: number }[] {
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  return points.map((p, i) => ({
    x: pad.l + (points.length === 1 ? w / 2 : (i / (points.length - 1)) * w),
    y: pad.t + (1 - (Math.min(5, Math.max(1, p.value)) - 1) / 4) * h,
  }));
}
