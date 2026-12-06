import { db } from "./db";
import { env } from "./env";
import { decrypt, encrypt } from "./crypto";
import { flag } from "./settings";
import { providerFetch } from "./usage";
import { isSteamId64 } from "./steam/ids";
import { MODULE_TOOLS } from "@/tools/registry";
import type { ToolMeta } from "@/tools/types";

/**
 * Optional FACEIT module. It is OFF until an API key exists (environment variable FACEIT_API_KEY, or a key saved
 * encrypted from the admin panel) AND `flag.faceit` is on. While off, no FACEIT page, link or sitemap entry exists
 * and no request is ever sent to FACEIT.
 */
const API = "https://open.faceit.com/data/v4";
const KEY_SETTING = "integration.faceit.key_enc";

export async function faceitKey(): Promise<string | undefined> {
  if (env.faceitApiKey) return env.faceitApiKey;
  const row = await db.setting.findUnique({ where: { key: KEY_SETTING } }).catch(() => null);
  if (!row || typeof row.value !== "string") return undefined;
  try { return decrypt(row.value); } catch { return undefined; }
}

export async function faceitStatus(): Promise<{ enabled: boolean; keySource: "environment" | "admin" | null; flagOn: boolean }> {
  const flagOn = await flag("flag.faceit").catch(() => false);
  const keySource = env.faceitApiKey ? "environment" : (await faceitKey()) ? "admin" : null;
  return { enabled: flagOn && !!keySource, keySource, flagOn };
}

export async function faceitEnabled(): Promise<boolean> {
  return (await faceitStatus()).enabled;
}

export async function saveFaceitKey(key: string, updatedBy: string): Promise<void> {
  const value = encrypt(key);
  await db.setting.upsert({ where: { key: KEY_SETTING }, create: { key: KEY_SETTING, value, updatedBy }, update: { value, updatedBy } });
}

export async function clearFaceitKey(): Promise<void> {
  await db.setting.deleteMany({ where: { key: KEY_SETTING } });
}

export type FaceitPlayer = {
  playerId: string;
  nickname: string;
  country: string | null;
  avatar: string | null;
  profileUrl: string;
  verified: boolean | null;
  cs2: { skillLevel: number | null; elo: number | null; region: string | null } | null;
};

export type FaceitStats = { label: string; value: string }[];

export type FaceitResult =
  | { ok: true; player: FaceitPlayer; stats: FaceitStats | null; fetchedAt: string }
  | { ok: false; status: number; error: string };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null);

/** Maps the Data API player object defensively: any missing field becomes null, never a guessed value. */
export function mapPlayer(d: Record<string, unknown>): FaceitPlayer | null {
  const playerId = str(d.player_id), nickname = str(d.nickname);
  if (!playerId || !nickname) return null;
  const games = (d.games ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const g = games.cs2;
  return {
    playerId,
    nickname,
    country: str(d.country)?.toUpperCase() ?? null,
    avatar: typeof d.avatar === "string" && /^https:\/\/[a-z0-9.-]+\.faceit(-cdn)?\.(com|net)\//i.test(d.avatar) ? d.avatar : null,
    profileUrl: `https://www.faceit.com/en/players/${encodeURIComponent(nickname)}`,
    verified: typeof d.verified === "boolean" ? d.verified : null,
    cs2: g ? { skillLevel: num(g.skill_level), elo: num(g.faceit_elo), region: str(g.region) } : null,
  };
}

/** Only these lifetime fields are shown, and only when FACEIT returns them. Labels are FACEIT's own keys. */
const LIFETIME_KEYS = ["Matches", "Wins", "Win Rate %", "Average K/D Ratio", "Average Headshots %", "Longest Win Streak", "Current Win Streak"];

export function mapStats(d: Record<string, unknown>): FaceitStats | null {
  const life = d.lifetime;
  if (!life || typeof life !== "object") return null;
  const out: FaceitStats = [];
  for (const k of LIFETIME_KEYS) {
    const v = (life as Record<string, unknown>)[k];
    if (typeof v === "string" || typeof v === "number") out.push({ label: k, value: String(v).slice(0, 24) });
  }
  return out.length ? out : null;
}

async function call(path: string, key: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await providerFetch("faceit", `${API}${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" } }, { retries: 1 });
  let body: Record<string, unknown> | null = null;
  try { body = (await res.json()) as Record<string, unknown>; } catch { body = null; }
  return { status: res.status, body };
}

/** Checks a key without saving it: a syntactically valid lookup that must not answer 401/403. */
export async function testFaceitKey(key: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const r = await call(`/players?game=cs2&game_player_id=76561197960287930`, key);
    if (r.status === 401 || r.status === 403) return { ok: false, detail: `FACEIT rejected the key (HTTP ${r.status}).` };
    if (r.status === 200 || r.status === 404) return { ok: true, detail: `FACEIT accepted the key (HTTP ${r.status}).` };
    return { ok: false, detail: `Unexpected answer from FACEIT (HTTP ${r.status}).` };
  } catch (e) {
    return { ok: false, detail: `Could not reach FACEIT: ${e instanceof Error ? e.message.slice(0, 120) : "network error"}` };
  }
}

export async function faceitLookup(steamId: string, withStats: boolean): Promise<FaceitResult> {
  if (!isSteamId64(steamId)) return { ok: false, status: 400, error: "Invalid SteamID64." };
  const key = (await faceitEnabled()) ? await faceitKey() : undefined;
  if (!key) return { ok: false, status: 404, error: "Not found" };
  try {
    const p = await call(`/players?game=cs2&game_player_id=${steamId}`, key);
    if (p.status === 404) return { ok: false, status: 404, error: "No FACEIT account is linked to this Steam account for CS2, as far as FACEIT’s public data shows." };
    if (p.status === 401 || p.status === 403) return { ok: false, status: 503, error: "FACEIT data is unavailable right now (the site’s API access was refused)." };
    if (p.status === 429) return { ok: false, status: 503, error: "FACEIT’s rate limit was reached. Try again in a minute." };
    const player = p.status === 200 && p.body ? mapPlayer(p.body) : null;
    if (!player) return { ok: false, status: 503, error: "FACEIT data is unavailable right now. Nothing is shown rather than guessing." };
    let stats: FaceitStats | null = null;
    if (withStats) {
      const s = await call(`/players/${encodeURIComponent(player.playerId)}/stats/cs2`, key).catch(() => null);
      stats = s && s.status === 200 && s.body ? mapStats(s.body) : null;
    }
    return { ok: true, player, stats, fetchedAt: new Date().toISOString() };
  } catch {
    return { ok: false, status: 503, error: "FACEIT data is unavailable right now. Nothing is shown rather than guessing." };
  }
}

/** Module tools presented as live, or an empty list while the module is off. Used by directory, sitemap and llms.txt. */
export async function enabledModuleTools(): Promise<ToolMeta[]> {
  if (!(await faceitEnabled().catch(() => false))) return [];
  return MODULE_TOOLS.filter((t) => t.module === "faceit").map((t) => ({ ...t, status: "live" as const, unavailableReason: undefined }));
}
