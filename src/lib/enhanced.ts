import type { Case, User } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { env } from "./env";
import { decrypt, encrypt } from "./crypto";
import { REPORT_REASONS, STATUS_LABEL, viewCase, type ReportReason } from "./cases";
import { getSetting } from "./settings";
import { HttpError } from "./session";
import { getProfile, type ProfileResult } from "./steam/api";
import { allFormats } from "./steam/ids";
import { providerFetch } from "./usage";

/** Fixed provider host. Never built from user input. */
const STEAM_API = "https://api.steampowered.com";
const CS2_APPID = 730;

/* ───────────────────────── Deeper public-account report ───────────────────────── */

/**
 * A datum is either a real value from Steam, explicitly "not shared" by the profile's privacy
 * settings, or "unavailable" (missing key / Steam error). It is never guessed and never zero-filled.
 */
export type Datum<T> = { state: "ok"; value: T } | { state: "not_shared" } | { state: "unavailable" };

export type BanHistoryEntry = { observedAt: string; bans: { vac?: number; game?: number; community?: boolean; economy?: string }; changes: Record<string, { from: unknown; to: unknown }> | null };

export type EnhancedReport = {
  steamId: string;
  fetchedAt: string;
  source: "Steam Web API (official, public data only)";
  profile: ProfileResult;
  formats: ReturnType<typeof allFormats>;
  visibility: "public" | "private" | "unknown";
  accountAge: Datum<{ createdAt: string; years: number; days: number; totalDays: number }>;
  steamLevel: Datum<number>;
  /** Minutes, as Steam reports them. `listed: false` = game details are public but CS2 is not among the visible games. */
  cs2Playtime: Datum<{ listed: boolean; totalMinutes: number; twoWeeksMinutes: number }>;
  banHistory: BanHistoryEntry[];
  disclaimer: string;
};

export const REPORT_DISCLAIMER =
  "Everything in this report is public information as provided by Steam at the time shown. None of it indicates cheating: account age, level, playtime, privacy settings and past bans do not show how someone played a particular match. Steam does not disclose which game a ban applies to or why it was issued.";

export type SteamJsonFetcher = (path: string, params: Record<string, string>) => Promise<unknown>;

const liveFetcher: SteamJsonFetcher = async (path, params) => {
  const key = env.steamApiKey;
  if (!key) throw new Error("STEAM_API_KEY is not configured");
  const res = await providerFetch("steam", `${STEAM_API}${path}?${new URLSearchParams({ key, ...params })}`, {}, { retries: 1 });
  if (!res.ok) throw new Error(`steam HTTP ${res.status}`);
  return res.json();
};

export function accountAge(timeCreatedSec: number, now = new Date()): { createdAt: string; years: number; days: number; totalDays: number } {
  const created = new Date(timeCreatedSec * 1000);
  let years = now.getUTCFullYear() - created.getUTCFullYear();
  const anniversary = new Date(created);
  anniversary.setUTCFullYear(created.getUTCFullYear() + years);
  if (anniversary > now) { years--; anniversary.setUTCFullYear(created.getUTCFullYear() + years); }
  const day = 86400_000;
  return { createdAt: created.toISOString(), years: Math.max(0, years), days: Math.max(0, Math.floor((now.getTime() - anniversary.getTime()) / day)), totalDays: Math.max(0, Math.floor((now.getTime() - created.getTime()) / day)) };
}

/** Pure interpretation of IPlayerService/GetSteamLevel. An empty response means the profile does not share it. */
export function parseSteamLevel(j: unknown): Datum<number> {
  const r = (j as { response?: { player_level?: unknown } } | null)?.response;
  if (!r || typeof r !== "object") return { state: "unavailable" };
  return typeof r.player_level === "number" && r.player_level >= 0 ? { state: "ok", value: r.player_level } : { state: "not_shared" };
}

/** Pure interpretation of IPlayerService/GetOwnedGames filtered to CS2. An empty response means game details are private. */
export function parseCs2Playtime(j: unknown): EnhancedReport["cs2Playtime"] {
  const r = (j as { response?: { game_count?: unknown; games?: { appid?: number; playtime_forever?: number; playtime_2weeks?: number }[] } } | null)?.response;
  if (!r || typeof r !== "object") return { state: "unavailable" };
  if (typeof r.game_count !== "number" && !Array.isArray(r.games)) return { state: "not_shared" };
  const g = (r.games ?? []).find((x) => x.appid === CS2_APPID);
  if (!g) return { state: "ok", value: { listed: false, totalMinutes: 0, twoWeeksMinutes: 0 } };
  return { state: "ok", value: { listed: true, totalMinutes: Number(g.playtime_forever) || 0, twoWeeksMinutes: Number(g.playtime_2weeks) || 0 } };
}

/**
 * Builds the deeper public-account report from official Steam Web API data plus our own stored
 * public-ban observations. Nothing here is cached beyond the standard public profile cache.
 */
export async function buildEnhancedReport(steamId: string, opts: { fetcher?: SteamJsonFetcher; profile?: ProfileResult; now?: Date } = {}): Promise<EnhancedReport> {
  const now = opts.now ?? new Date();
  const formats = allFormats(steamId); // throws on an invalid SteamID64
  const profile = opts.profile ?? (await getProfile(steamId));
  const canFetch = !!opts.fetcher || !!env.steamApiKey;
  const fetcher = opts.fetcher ?? liveFetcher;

  const [steamLevel, cs2Playtime] = await Promise.all([
    canFetch && profile.summary ? fetcher("/IPlayerService/GetSteamLevel/v1/", { steamid: steamId }).then(parseSteamLevel).catch((): Datum<number> => ({ state: "unavailable" })) : Promise.resolve<Datum<number>>({ state: "unavailable" }),
    canFetch && profile.summary ? fetcher("/IPlayerService/GetOwnedGames/v1/", { steamid: steamId, "appids_filter[0]": String(CS2_APPID), include_played_free_games: "1" }).then(parseCs2Playtime).catch((): EnhancedReport["cs2Playtime"] => ({ state: "unavailable" })) : Promise.resolve<EnhancedReport["cs2Playtime"]>({ state: "unavailable" }),
  ]);

  const s = profile.summary;
  const obs = await db.banObservation.findMany({ where: { steamId }, orderBy: { observedAt: "desc" }, take: 50 });
  return {
    steamId,
    fetchedAt: now.toISOString(),
    source: "Steam Web API (official, public data only)",
    profile,
    formats,
    visibility: !s ? "unknown" : s.visibility === 3 ? "public" : "private",
    accountAge: !s ? { state: "unavailable" } : s.timeCreated ? { state: "ok", value: accountAge(s.timeCreated, now) } : { state: "not_shared" },
    steamLevel,
    cs2Playtime,
    banHistory: obs.map((o) => ({ observedAt: o.observedAt.toISOString(), bans: (o.bans ?? {}) as BanHistoryEntry["bans"], changes: (o.changes ?? null) as BanHistoryEntry["changes"] })),
    disclaimer: REPORT_DISCLAIMER,
  };
}

/* ─────────────────────────────── Evidence organiser ─────────────────────────────── */

export const EVIDENCE_CATEGORIES = {
  aim: "Aim",
  walls: "Awareness through walls",
  movement: "Movement or other",
  griefing: "Griefing",
  comms: "Voice or text chat",
  other: "Other",
} as const;
export type EvidenceCategory = keyof typeof EVIDENCE_CATEGORIES;
export const EVIDENCE_MAX_ITEMS = 50;

export const EVIDENCE_ITEM_SCHEMA = z.object({
  round: z.number().int().min(1).max(99).nullable(),
  /** Demo tick (digits) or clock time m:ss / mm:ss. Empty when not known. */
  time: z.string().trim().regex(/^(?:\d{1,8}|\d{1,3}:[0-5]\d)?$/, "use a tick number or mm:ss"),
  category: z.enum(Object.keys(EVIDENCE_CATEGORIES) as [EvidenceCategory, ...EvidenceCategory[]]),
  description: z.string().trim().min(1).max(300),
}).strict();
export const EVIDENCE_SCHEMA = z.object({ items: z.array(EVIDENCE_ITEM_SCHEMA).max(EVIDENCE_MAX_ITEMS) }).strict();
export type EvidenceItem = z.infer<typeof EVIDENCE_ITEM_SCHEMA>;

/** Owner + enhanced only. Anything else is indistinguishable from "not found" unless the case is simply not enhanced. */
export async function getEnhancedCase(user: Pick<User, "id">, publicId: string): Promise<Case> {
  const c = await db.case.findFirst({ where: { publicId, reporterId: user.id, removedAt: null } });
  if (!c) throw new HttpError(404, "Case not found.", "not_found");
  if (!c.enhanced) throw new HttpError(403, "This case does not have an Enhanced Report.", "not_enhanced");
  return c;
}

export function readEvidenceItems(c: Pick<Case, "evidenceItemsEnc" | "evidenceExpiresAt">): EvidenceItem[] {
  if (!c.evidenceItemsEnc) return [];
  if (c.evidenceExpiresAt && c.evidenceExpiresAt <= new Date()) return []; // past retention: treated as already removed
  try {
    const parsed = z.array(EVIDENCE_ITEM_SCHEMA).safeParse(JSON.parse(decrypt(c.evidenceItemsEnc)));
    return parsed.success ? parsed.data : [];
  } catch { return []; }
}

/** Saves the organised evidence encrypted, and makes sure a retention deadline exists. */
export async function saveEvidenceItems(user: Pick<User, "id">, publicId: string, items: unknown): Promise<{ items: EvidenceItem[]; evidenceExpiresAt: string | null }> {
  const c = await getEnhancedCase(user, publicId);
  const p = z.array(EVIDENCE_ITEM_SCHEMA).max(EVIDENCE_MAX_ITEMS).safeParse(items);
  if (!p.success) throw new HttpError(400, p.error.issues.map((i) => `${i.path.join(".") || "items"}: ${i.message}`).join("; "), "validation");
  let expires = c.evidenceExpiresAt;
  // A deadline in the past means the retention job already cleared the old content: new content starts a new period.
  if (p.data.length && (!expires || expires <= new Date())) {
    const days = await getSetting("retention.evidence_days");
    expires = new Date(Date.now() + days * 86400_000);
  }
  const updated = await db.case.update({ where: { id: c.id }, data: { evidenceItemsEnc: p.data.length ? encrypt(JSON.stringify(p.data)) : null, evidenceExpiresAt: expires } });
  return { items: p.data, evidenceExpiresAt: updated.evidenceExpiresAt?.toISOString() ?? null };
}

/* ─────────────────────────────── Private case summary ─────────────────────────────── */

const utc = (s: string | Date) => new Date(s).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }) + " UTC";
/** Keeps user text on its own lines without letting it open headings or code fences in the document. */
const quote = (s: string) => s.split(/\r?\n/).map((l) => `> ${l}`).join("\n");
const inline = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/\|/g, "\\|");
const hours = (min: number) => `${(min / 60).toFixed(1)} h`;

function datumText<T>(d: Datum<T>, fmt: (v: T) => string): string {
  return d.state === "ok" ? fmt(d.value) : d.state === "not_shared" ? "Not shared by this profile" : "Unavailable";
}

export function renderCaseSummary(c: Case, report: EnhancedReport): string {
  const v = viewCase(c);
  const items = readEvidenceItems(c);
  const s = report.profile.summary;
  const b = report.profile.bans;
  const f = report.formats;
  const L: string[] = [];
  L.push(`# CS2Police private case summary — ${v.publicId}`, "");
  L.push("_Private document prepared for the case owner. It has not been sent to Valve, Steam or anyone else._", "");
  L.push("## Case", "");
  L.push(`- Case ID: ${v.publicId}`);
  L.push(`- Prepared: ${utc(v.createdAt)}`);
  L.push(`- Status: ${STATUS_LABEL[v.status]}`);
  if (v.submittedMarkedAt) L.push(`- You marked it submitted: ${utc(v.submittedMarkedAt)} (your own record; not confirmed by Valve)`);
  if (v.archivedAt) L.push(`- Archived: ${utc(v.archivedAt)}`);
  L.push(`- Summary generated: ${utc(report.fetchedAt)}`, "");
  L.push("## Player", "");
  L.push(`- Name: ${inline(v.targetName ?? s?.personaName ?? "Unknown")}`);
  L.push(`- SteamID64: ${v.targetSteamId}`);
  L.push(`- Profile: https://steamcommunity.com/profiles/${v.targetSteamId}`, "");
  L.push("## Reason you selected", "", REPORT_REASONS[v.reason as ReportReason] ?? inline(v.reason), "");
  L.push("## Match context", "", v.matchContext ? quote(v.matchContext) : "Not provided.", "");
  L.push("## Your notes", "", v.evidence ? quote(v.evidence) : v.evidenceExpiresAt && !items.length ? "Removed after the retention period." : "Not provided.", "");
  L.push("## Organised evidence", "");
  if (!items.length) L.push("No entries.", "");
  else {
    L.push("| # | Round | Tick / time | Category | What to look at |", "|---|---|---|---|---|");
    items.forEach((it, i) => L.push(`| ${i + 1} | ${it.round ?? "—"} | ${it.time || "—"} | ${EVIDENCE_CATEGORIES[it.category]} | ${inline(it.description)} |`));
    L.push("");
  }
  L.push("## Public-account report snapshot", "");
  L.push(`Source: ${report.source}. Profile data fetched ${utc(report.profile.fetchedAt)}${report.profile.fromCache ? " (cached copy)" : ""}.`, "");
  if (!s) L.push(`- Profile: Unavailable${report.profile.unavailable === "not_found" ? " (Steam has no profile with this ID)" : " (Steam data could not be loaded when this summary was generated)"}`);
  else {
    L.push(`- Current name: ${inline(s.personaName)}`);
    L.push(`- Profile visibility: ${report.visibility === "public" ? "Public" : "Private or friends-only"}`);
    L.push(`- Country shown on profile: ${s.countryCode ?? "Not shared by this profile"}`);
  }
  L.push(`- Account created: ${datumText(report.accountAge, (a) => `${utc(a.createdAt)} — ${a.years} years, ${a.days} days ago`)}`);
  L.push(`- Steam level: ${datumText(report.steamLevel, (n) => String(n))}`);
  L.push(`- CS2 playtime (total): ${datumText(report.cs2Playtime, (p) => (p.listed ? hours(p.totalMinutes) : "CS2 is not among this profile's visible games"))}`);
  L.push(`- CS2 playtime (last two weeks): ${datumText(report.cs2Playtime, (p) => (p.listed ? hours(p.twoWeeksMinutes) : "CS2 is not among this profile's visible games"))}`);
  if (!b) L.push("- Public ban record: Unavailable");
  else {
    L.push(`- VAC bans on record: ${b.numberOfVacBans}`);
    L.push(`- Game bans on record: ${b.numberOfGameBans}`);
    if (b.numberOfVacBans + b.numberOfGameBans > 0) L.push(`- Days since last ban: ${b.daysSinceLastBan}`);
    L.push(`- Community ban: ${b.communityBanned ? "Yes" : "No"}`);
    L.push(`- Economy ban: ${b.economyBan === "none" ? "None" : inline(b.economyBan)}`);
  }
  L.push("", "### SteamID formats", "");
  L.push(`- SteamID64: ${f.steamId64}`, `- SteamID2: ${f.steamId2} (legacy form: ${f.steamId2Legacy})`, `- SteamID3: ${f.steamId3}`, `- Account ID: ${f.accountId}`, `- Hex: ${f.hex}`, "");
  L.push("### Public ban changes observed by CS2Police", "");
  const changes = report.banHistory.filter((h) => h.changes);
  if (!changes.length) L.push("No changes to the public ban record have been observed by CS2Police for this account. That only covers periods in which the account was being monitored.", "");
  else {
    for (const h of changes) L.push(`- ${utc(h.observedAt)}: ${Object.entries(h.changes ?? {}).map(([k, x]) => `${k} ${String(x.from)} → ${String(x.to)}`).join(", ")}`);
    L.push("");
  }
  L.push("## How to submit the report yourself", "");
  L.push("Enhanced Report tracks changes to the public Steam ban record. Check your dashboard for updates. Email requires a verified address and enabled alerts. A change does not prove which game or report caused it.", "");
  L.push("**Option 1 — in Counter-Strike 2**", "", "1. During the match, or from Your Matches afterwards, open the scoreboard.", "2. Select the player's name and choose Report.", "3. Tick the category that matches the reason in this case and submit.", "");
  L.push("**Option 2 — from the Steam profile**", "", `1. Open https://steamcommunity.com/profiles/${v.targetSteamId} while signed in to Steam.`, "2. Select the … (More) button and choose Report Player.", "3. Pick the reason, select Counter-Strike 2 where asked, add your notes and submit.", "");
  L.push("## Disclaimers", "");
  L.push(`- ${report.disclaimer}`);
  L.push("- CS2Police is an independent community service. It is not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency.");
  L.push("- This document is not proof of cheating and does not accuse anyone. Only Valve decides whether an account is banned, and Valve does not tell third parties what happened to a report.");
  L.push("- Submit the report yourself in Steam or CS2. This file is a private record only.");
  L.push("- Please do not publish this document or use it to harass anyone.", "");
  return L.join("\n");
}

/** Owner + enhanced only. `report` can be injected (tests); otherwise it is built live from Steam. */
export async function buildCaseSummary(user: Pick<User, "id">, publicId: string, opts: { report?: EnhancedReport } = {}): Promise<{ filename: string; markdown: string }> {
  const c = await getEnhancedCase(user, publicId);
  const report = opts.report ?? (await buildEnhancedReport(c.targetSteamId));
  return { filename: `CS2Police-case-${c.publicId}.md`, markdown: renderCaseSummary(c, report) };
}
