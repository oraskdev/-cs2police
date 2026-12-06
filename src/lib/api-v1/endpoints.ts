import { env } from "../env";
import { getSetting } from "../settings";
import { ApiError, type EndpointResult } from "./core";
import { LIVE_TOOLS } from "@/tools/registry";
import { isEmbeddable } from "@/tools/embeddable";
import { allFormats, parseSteamInput } from "@/lib/steam/ids";
import { BAND_TEXT, CS2_YAW, GAMES, cm360, convertSens, degPerCm, edpi, gameCm360, round, roundForGame, speedBand, type GameId } from "@/tools/sens/sens.logic";
import { CATEGORIES, COMMANDS, categoryInfo, searchCommands, type CommandCategory, type CommandEntry } from "@/content/commands";

/**
 * Developer API v1 endpoints as plain functions: query parameters in, JSON body out.
 * No network access and no user data anywhere in this file. Every calculation is delegated to the same
 * pure module the matching tool page uses, so the API and the site cannot disagree.
 */
const site = () => env.origin;
const bad = (param: string, message: string) => new ApiError(400, "invalid_parameter", `${param}: ${message}`);

function required(sp: URLSearchParams, name: string): string {
  const v = sp.get(name);
  if (v === null || v.trim() === "") throw new ApiError(400, "missing_parameter", `${name}: this query parameter is required.`);
  return v.trim();
}

/** Strict decimal number: digits with an optional fraction. No exponent, sign, hex or whitespace tricks. */
function num(sp: URLSearchParams, name: string, o: { min: number; max: number; optional?: boolean; exclusiveMin?: boolean }): number | undefined {
  const raw = sp.get(name);
  if (raw === null || raw.trim() === "") {
    if (o.optional) return undefined;
    throw new ApiError(400, "missing_parameter", `${name}: this query parameter is required.`);
  }
  const s = raw.trim();
  if (!/^\d{1,9}(?:\.\d{1,9})?$/.test(s)) throw bad(name, "must be a plain decimal number, for example 800 or 1.25.");
  const n = Number(s);
  if (!Number.isFinite(n) || n > o.max || n < o.min || (o.exclusiveMin && n <= o.min)) throw bad(name, `must be ${o.exclusiveMin ? "greater than" : "at least"} ${o.min} and at most ${o.max}.`);
  return n;
}

const DPI = { min: 50, max: 64000 };
const CS2_SENS = { min: 0, max: 100, exclusiveMin: true };

/* ───────────── GET /api/v1/tools ───────────── */

export async function toolsEndpoint(): Promise<EndpointResult> {
  const overrides = ((await getSetting("tools.overrides").catch(() => ({}))) ?? {}) as Record<string, { disabled?: boolean }>;
  const tools = LIVE_TOOLS.filter((t) => !overrides[t.slug]?.disabled).map((t) => ({
    slug: t.slug,
    name: t.name,
    description: t.description,
    category: t.category,
    url: `${site()}/${t.slug}`,
    embeddable: isEmbeddable(t.slug),
    ...(isEmbeddable(t.slug) ? { embedUrl: `${site()}/embed/${t.slug}` } : {}),
    updated: t.updated,
  }));
  return { count: tools.length, tools, url: `${site()}/tools` };
}

/* ───────────── GET /api/v1/steamid ───────────── */

export function steamIdEndpoint(sp: URLSearchParams): EndpointResult {
  const input = required(sp, "input");
  if (input.length > 200) throw bad("input", "is too long to be a SteamID.");
  const parsed = parseSteamInput(input);
  if (parsed.kind === "invalid") throw bad("input", parsed.reason);
  if (parsed.kind === "vanity") {
    throw new ApiError(422, "vanity_not_supported", "input: custom profile URLs (steamcommunity.com/id/<name>) need a Steam lookup, which this API does not perform. Send a SteamID64, SteamID2, SteamID3 or a /profiles/<id> link.");
  }
  const f = allFormats(parsed.steamId64);
  return {
    input,
    steamId64: f.steamId64,
    steamId2: f.steamId2,
    steamId2Legacy: f.steamId2Legacy,
    steamId3: f.steamId3,
    accountId: f.accountId,
    hex: f.hex,
    profileUrl: f.profileUrl,
    note: "Pure format conversion. No Steam request is made, so this does not confirm that the account exists.",
    url: `${site()}/steamid-converter`,
  };
}

/* ───────────── GET /api/v1/sensitivity/games ───────────── */

const GAME_IDS = Object.keys(GAMES) as GameId[];

export function sensitivityGamesEndpoint(): EndpointResult {
  return {
    count: GAME_IDS.length,
    games: GAME_IDS.map((id) => {
      const g = GAMES[id];
      return { id: g.id, name: g.name, setting: g.setting, scale: g.scale === "pubg" ? "exponential" : "linear", degreesPerCount: g.scale === "linear" ? g.yaw : null, min: g.min, max: g.max, decimals: g.decimals };
    }),
    url: `${site()}/cs2-sensitivity-converter`,
  };
}

/* ───────────── GET /api/v1/sensitivity/convert ───────────── */

function game(sp: URLSearchParams, name: string): GameId {
  const v = required(sp, name).toLowerCase();
  if (!(GAME_IDS as string[]).includes(v)) throw bad(name, `unknown game. Supported: ${GAME_IDS.join(", ")}.`);
  return v as GameId;
}

const PAIR_PAGE: Partial<Record<GameId, string>> = { valorant: "valorant-to-cs2-sensitivity", fortnite: "fortnite-to-cs2-sensitivity", pubg: "pubg-to-cs2-sensitivity", overwatch: "overwatch-to-cs2-sensitivity", apex: "apex-to-cs2-sensitivity" };

export function sensitivityConvertEndpoint(sp: URLSearchParams): EndpointResult {
  const from = game(sp, "from");
  const to = game(sp, "to");
  const gf = GAMES[from], gt = GAMES[to];
  const sens = num(sp, "sens", { min: gf.min, max: gf.max })!;
  const dpi = num(sp, "dpi", { ...DPI, optional: true });
  const exact = convertSens(from, to, sens);
  if (exact === null) throw bad("sens", `cannot be converted from ${gf.name} to ${gt.name}.`);
  const rounded = roundForGame(to, exact, dpi ?? 800);
  const inRange = exact >= gt.min && exact <= gt.max;
  const cm = dpi === undefined ? null : gameCm360(from, dpi, sens);
  return {
    from: { game: from, name: gf.name, setting: gf.setting, sensitivity: sens },
    to: {
      game: to,
      name: gt.name,
      setting: gt.setting,
      sensitivity: round(exact, 6),
      menuValue: rounded ? rounded.value : null,
      menuDecimals: gt.decimals,
      withinGameRange: inRange,
    },
    dpi: dpi ?? null,
    cmPer360: cm === null ? null : round(cm, 3),
    inchesPer360: cm === null ? null : round(cm / 2.54, 3),
    menuValueDriftPercent: dpi !== undefined && rounded && rounded.driftPct !== null ? round(rounded.driftPct, 3) : null,
    method: "Matches hipfire degrees turned per mouse count, which is the same physical distance for a 360° turn at the same DPI. Field of view and scope multipliers are not part of the conversion.",
    url: `${site()}/${to === "cs2" && PAIR_PAGE[from] ? PAIR_PAGE[from] : "cs2-sensitivity-converter"}`,
  };
}

/* ───────────── GET /api/v1/edpi ───────────── */

export function edpiEndpoint(sp: URLSearchParams): EndpointResult {
  const dpi = num(sp, "dpi", DPI)!;
  const sens = num(sp, "sens", CS2_SENS)!;
  const v = edpi(dpi, sens);
  if (v === null) throw bad("sens", "cannot be used to calculate eDPI.");
  return { dpi, sensitivity: sens, edpi: round(v, 4), formula: "eDPI = DPI × in-game sensitivity", url: `${site()}/edpi-calculator` };
}

/* ───────────── GET /api/v1/cm360 ───────────── */

export function cm360Endpoint(sp: URLSearchParams): EndpointResult {
  const dpi = num(sp, "dpi", DPI)!;
  const sens = num(sp, "sens", CS2_SENS)!;
  const yaw = num(sp, "yaw", { min: 0, max: 1, exclusiveMin: true, optional: true }) ?? CS2_YAW;
  const cm = cm360(dpi, sens, yaw);
  const perCm = degPerCm(dpi, sens, yaw);
  if (cm === null || perCm === null) throw bad("sens", "cannot be used to calculate cm/360.");
  const band = speedBand(cm);
  return {
    dpi,
    sensitivity: sens,
    yaw,
    cmPer360: round(cm, 3),
    inchesPer360: round(cm / 2.54, 3),
    cmPer180: round(cm / 2, 3),
    degreesPerCm: round(perCm, 3),
    edpi: round(dpi * sens, 4),
    band: band ? { id: band, label: BAND_TEXT[band].label } : null,
    formula: "cm/360 = (360 ÷ (DPI × m_yaw × sensitivity)) × 2.54",
    url: `${site()}/cm-360-calculator`,
  };
}

/* ───────────── GET /api/v1/commands and /api/v1/commands/{name} ───────────── */

const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as string[];
export const COMMANDS_LIMIT_DEFAULT = 20;
export const COMMANDS_LIMIT_MAX = 50;

function brief(c: CommandEntry) {
  return {
    name: c.name,
    slug: c.slug,
    category: c.category,
    type: c.type,
    summary: c.summary,
    defaultValue: c.defaultValue ?? null,
    requiresCheats: c.requiresCheats,
    scope: c.scope,
    url: `${site()}/commands/${c.slug}`,
  };
}

export function commandsEndpoint(sp: URLSearchParams): EndpointResult {
  const q = (sp.get("q") ?? "").trim();
  if (q.length > 100) throw bad("q", "must be 100 characters or fewer.");
  const rawLimit = sp.get("limit");
  let limit = COMMANDS_LIMIT_DEFAULT;
  if (rawLimit !== null && rawLimit !== "") {
    if (!/^\d{1,3}$/.test(rawLimit.trim())) throw bad("limit", `must be a whole number from 1 to ${COMMANDS_LIMIT_MAX}.`);
    limit = Number(rawLimit.trim());
    if (limit < 1 || limit > COMMANDS_LIMIT_MAX) throw bad("limit", `must be a whole number from 1 to ${COMMANDS_LIMIT_MAX}.`);
  }
  const rawCat = (sp.get("category") ?? "").trim().toLowerCase();
  if (rawCat && !CATEGORY_IDS.includes(rawCat)) throw bad("category", `unknown category. Supported: ${CATEGORY_IDS.join(", ")}.`);
  const matches = searchCommands(COMMANDS, q, rawCat ? (rawCat as CommandCategory) : "all");
  return {
    query: q,
    category: rawCat || null,
    total: matches.length,
    count: Math.min(limit, matches.length),
    limit,
    commands: matches.slice(0, limit).map(brief),
    url: `${site()}/commands`,
  };
}

const BY_NAME = new Map<string, CommandEntry>();
for (const c of COMMANDS) { BY_NAME.set(c.name.toLowerCase(), c); BY_NAME.set(c.slug, c); }

export function commandEndpoint(_sp: URLSearchParams, params: { name: string }): EndpointResult {
  let name = params.name ?? "";
  try { name = decodeURIComponent(name); } catch { /* keep the raw segment */ }
  name = name.trim().toLowerCase();
  if (!name || name.length > 80) throw bad("name", "must be a console command name such as cl_crosshair_gap.");
  const c = BY_NAME.get(name);
  if (!c) throw new ApiError(404, "not_found", `No console command named '${name.slice(0, 80)}' is in the reference. Search with /api/v1/commands?q=…`);
  return {
    ...brief(c),
    categoryLabel: categoryInfo(c.category).label,
    syntax: c.syntax,
    valueRange: c.valueRange ?? null,
    examples: c.examples,
    related: c.related.map((slug) => BY_NAME.get(slug)).filter((r): r is CommandEntry => !!r).map((r) => ({ name: r.name, slug: r.slug, url: `${site()}/commands/${r.slug}` })),
    sources: c.sources,
    updated: c.updated,
  };
}
