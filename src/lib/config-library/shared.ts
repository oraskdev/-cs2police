/**
 * Community config library: pure rules shared by the server, the pages and the tests.
 * Validation never executes config text; it only tokenises it with the same parser the vault and the diff tool use.
 */
import { createHash } from "node:crypto";
import { COMMANDS } from "@/content/commands";
import { parseConfig, splitCommands, tokenize } from "@/tools/config/diff.logic";
import { DEFAULT_CROSSHAIR, decodeShareCode, normalizeCrosshair, type Crosshair } from "@/tools/config/crosshair.logic";

export * from "./constants";
import { LIBRARY_RATING_MIN, INDEX_DESCRIPTION_MIN, TITLE_MIN, TITLE_MAX, DESCRIPTION_MAX, TEXT_MAX_BYTES, TEXT_MAX_LINES, ALIAS_MAX, ALIAS_REVIEW, isLibraryType, type LibraryType } from "./constants";

/* ───────────────────────────── Text cleaning ───────────────────────────── */

/** Plain text for titles and descriptions: no tags, no control characters, collapsed whitespace. */
export function cleanText(input: string, multiline = true): string {
  let s = String(input ?? "");
  s = s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "");
  if (!multiline) s = s.replace(/\s+/g, " ");
  else s = s.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n");
  return s.trim();
}

const TLDS = "com|net|org|gg|io|ru|xyz|me|tv|co|info|biz|link|site|online|store|shop|app|dev|ly|to|cc|pw|top|club|de|uk|eu|su|cn|tk|ml|ga|cf|gq";
const LINK_RE = new RegExp(`(https?:\\/\\/|www\\.|\\b[a-z0-9-]{2,}\\.(?:${TLDS})(?:\\/|\\b))`, "i");
const HTML_RE = /<\s*\/?\s*[a-z!][^>]*>|&(?:lt|gt|#x?[0-9a-f]+);|javascript:/i;
export const hasLink = (s: string) => LINK_RE.test(s);
export const hasHtml = (s: string) => HTML_RE.test(s);

/* ───────────────────────────── Normalisation & duplicate hashes ───────────────────────────── */

/** Statement list: comments, blank lines, quotes and case removed; numbers normalised ("1.0" = "1"). */
export function statements(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    for (const cmd of splitCommands(raw)) {
      const t = tokenize(cmd).map((x) => x.trim().toLowerCase()).filter(Boolean);
      if (!t.length) continue;
      out.push(t.map((x) => (/^-?(\d+\.?\d*|\.\d+)$/.test(x) ? String(Number(x)) : x.replace(/\s+/g, " "))).join(" "));
    }
  }
  return out;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Exact duplicate: same statements in the same order (formatting, comments and quoting ignored). */
export function textHash(text: string): string {
  return sha(statements(text).join("\n"));
}

/** Near duplicate: the same set of statements in any order, repeated lines ignored. */
export function commandSetHash(text: string): string {
  return sha([...new Set(statements(text))].sort().join("\n"));
}

/* ───────────────────────────── Crosshair preview ───────────────────────────── */

const XHAIR: Record<string, (c: Crosshair, v: number) => void> = {
  cl_crosshairstyle: (c, v) => { c.style = v; },
  cl_crosshair_length: (c, v) => { c.length = v; },
  cl_crosshair_thickness: (c, v) => { c.thickness = v; },
  cl_crosshair_gap: (c, v) => { c.gap = v; },
  cl_crosshair_screen_height: (c, v) => { c.screenHeight = v; },
  cl_crosshairdot: (c, v) => { c.centerDot = v !== 0; },
  cl_crosshair_t: (c, v) => { c.tStyle = v !== 0; },
  cl_crosshair_recoil: (c, v) => { c.followRecoil = v !== 0; },
  cl_crosshair_drawoutline: (c, v) => { c.outlineMode = v; },
  cl_crosshaircolor_r: (c, v) => { c.red = v; },
  cl_crosshaircolor_g: (c, v) => { c.green = v; },
  cl_crosshaircolor_b: (c, v) => { c.blue = v; },
  cl_crosshaircolor_a: (c, v) => { c.alpha = v; },
  cl_crosshairoutline_r: (c, v) => { c.outlineRed = v; },
  cl_crosshairoutline_g: (c, v) => { c.outlineGreen = v; },
  cl_crosshairoutline_b: (c, v) => { c.outlineBlue = v; },
  cl_crosshairoutline_a: (c, v) => { c.outlineAlpha = v; },
};
/** At least one of these must be present for a faithful preview (the current pixel-based crosshair system). */
const XHAIR_SHAPE = ["cl_crosshair_length", "cl_crosshair_thickness", "cl_crosshair_gap"];
const SHARE_CODE_RE = /\b(CS[A-Za-z0-9]{44}|CSGO(?:-[A-Za-z0-9]{5}){5})\b/;

/**
 * A crosshair we can draw faithfully: from a share code in the text, or from the current CS2 pixel commands.
 * Legacy CS:GO-unit commands alone (cl_crosshairsize …) return null: their size depends on resolution, so we do not guess.
 */
export function crosshairFromText(text: string): Crosshair | null {
  const code = SHARE_CODE_RE.exec(text);
  if (code) {
    const d = decodeShareCode(code[1]);
    if (d.ok && "crosshair" in d) return normalizeCrosshair(d.crosshair);
  }
  const p = parseConfig(text);
  if (!XHAIR_SHAPE.some((k) => p.cvars.has(k))) return null;
  const c: Crosshair = { ...DEFAULT_CROSSHAIR };
  for (const [k, set] of Object.entries(XHAIR)) {
    const raw = p.cvars.get(k);
    if (raw === undefined) continue;
    const v = Number(raw === "true" ? 1 : raw === "false" ? 0 : raw);
    if (Number.isFinite(v)) set(c, v);
  }
  return normalizeCrosshair(c);
}

/* ───────────────────────────── Automatic validation ───────────────────────────── */

export type Severity = "block" | "review" | "info";
export type Finding = { code: string; severity: Severity; message: string };

const BY_NAME = new Map(COMMANDS.map((c) => [c.name.toLowerCase(), c]));
/** Never accepted in the library, whether or not our reference lists them. */
const DENY: Record<string, string> = {
  sv_cheats: "sv_cheats switches on cheat-protected commands; the library only accepts settings that work on official servers.",
  rcon_password: "Server passwords do not belong in a shared config.",
  sv_password: "Server passwords do not belong in a shared config.",
  cl_yawspeed: "cl_yawspeed with turn binds is used for spin binds; it is not accepted in the library.",
  cl_pitchup: "Pitch-limit commands are used for view-angle exploits; they are not accepted in the library.",
  cl_pitchdown: "Pitch-limit commands are used for view-angle exploits; they are not accepted in the library.",
  wait: "wait-based scripts automate input; they are not accepted in the library.",
};
/** Actions whose combination in one key press is blocked by CS2 on official servers (jump-throw, duck-jump, null binds). */
const ACTIONS = new Set(["attack", "attack2", "jump", "duck", "forward", "back", "moveleft", "moveright", "left", "right", "use", "sprint", "reload"]);
const OPPOSITE: [string, string][] = [["moveleft", "moveright"], ["forward", "back"], ["left", "right"]];
const SYNTAX = new Set(["bind", "unbind", "unbindall", "alias", "exec", "execifexists", "echo", "host_writeconfig", "buy", "say", "say_team", "toggle", "incrementvar", "slot1", "slot2", "slot3", "slot4", "slot5"]);

/** In the verified reference, in either +action / -action form. */
const known = (n: string) => BY_NAME.has(n) || BY_NAME.has(n.replace(/^-/, "+")) || (/^[+-]/.test(n) && BY_NAME.has(n.slice(1)));

type Cmd = { name: string; args: string[] };
const cmds = (value: string): Cmd[] => splitCommands(value).map((c) => { const t = tokenize(c); return { name: (t[0] ?? "").toLowerCase(), args: t.slice(1) }; }).filter((c) => c.name);

/** Every command name used anywhere: top level, inside binds and inside aliases. */
function allNames(p: ReturnType<typeof parseConfig>): Set<string> {
  const names = new Set<string>([...p.cvars.keys(), ...[...p.commands].map((c) => c.split(" ")[0])]);
  for (const v of [...p.binds.values(), ...p.aliases.values()]) for (const c of cmds(v)) names.add(c.name);
  return names;
}

/** Multi-action automation: one key or alias pressing or releasing two different game actions. */
function automation(value: string): string | null {
  const acts = new Map<string, Set<string>>();
  for (const c of cmds(value)) {
    const m = /^([+-])([a-z0-9_]+)$/.exec(c.name);
    if (!m || !ACTIONS.has(m[2])) continue;
    if (!acts.has(m[2])) acts.set(m[2], new Set());
    acts.get(m[2])!.add(m[1]);
  }
  for (const [a, b] of OPPOSITE) if (acts.has(a) && acts.has(b)) return "null-bind";
  return acts.size >= 2 ? "multi-action" : null;
}

/** Alias call graph cycles (looping scripts). `alias x y` inside an alias is an assignment, not a call. */
function aliasCycle(aliases: Map<string, string>): string | null {
  const calls = new Map<string, string[]>();
  for (const [name, v] of aliases) calls.set(name, cmds(v).filter((c) => c.name !== "alias" && aliases.has(c.name)).map((c) => c.name));
  const state = new Map<string, 1 | 2>();
  const visit = (n: string): boolean => {
    if (state.get(n) === 1) return true;
    if (state.get(n) === 2) return false;
    state.set(n, 1);
    for (const m of calls.get(n) ?? []) if (visit(m)) return true;
    state.set(n, 2);
    return false;
  };
  for (const n of calls.keys()) if (visit(n)) return n;
  return null;
}

export type SubmissionInput = { title: string; description: string; type: string; text: string };
export type Validation = { findings: Finding[]; blocked: boolean; needsReview: boolean; title: string; description: string; hasCrosshair: boolean };

/**
 * Automatic moderation. `block` findings refuse the publish outright; `review` findings send it to the moderation queue;
 * a submission with neither is approved automatically. `info` findings are shown as compatibility notes only.
 */
export function validateSubmission(input: SubmissionInput): Validation {
  const f: Finding[] = [];
  const add = (code: string, severity: Severity, message: string) => { if (!f.some((x) => x.code === code)) f.push({ code, severity, message }); };
  const title = cleanText(input.title, false);
  const description = cleanText(input.description ?? "");
  const text = String(input.text ?? "").replace(/\r\n?/g, "\n");

  if (title.length < TITLE_MIN || title.length > TITLE_MAX) add("title_length", "block", `The title must be ${TITLE_MIN}–${TITLE_MAX} characters.`);
  if (description.length > DESCRIPTION_MAX) add("description_length", "block", `The description can be at most ${DESCRIPTION_MAX} characters.`);
  if (!isLibraryType(input.type)) add("type", "block", "Choose what kind of config this is.");
  for (const [field, v] of [["title", title], ["description", description], ["config text", text]] as const) {
    if (hasHtml(v)) add(`html_${field.split(" ")[0]}`, "block", `HTML is not allowed in the ${field}.`);
    if (hasLink(v)) add(`link_${field.split(" ")[0]}`, "block", `Links are not allowed in the ${field}. Describe the config in words instead.`);
  }
  if (Buffer.byteLength(text, "utf8") > TEXT_MAX_BYTES) add("oversized", "block", "The config is larger than 8 KB.");
  if (text.split("\n").length > TEXT_MAX_LINES) add("too_many_lines", "block", `The config has more than ${TEXT_MAX_LINES} lines.`);
  if (text.includes("\u0000")) add("binary", "block", "The config must be plain text.");

  const p = parseConfig(text);
  const names = allNames(p);
  const recognised = [...names].filter((n) => known(n) || SYNTAX.has(n)).length;
  if (!text.trim() || (p.cvars.size + p.binds.size + p.aliases.size + p.commands.size === 0)) add("empty", "block", "This does not look like a CS2 config: no commands were found.");

  for (const n of names) {
    if (DENY[n]) add(`deny_${n}`, "block", DENY[n]);
    const e = BY_NAME.get(n);
    if (e?.requiresCheats) add(`cheat_${n}`, "block", `${e.name} needs sv_cheats 1, so it is a practice-server command. The library only accepts settings that work on official servers.`);
  }
  for (const [key, v] of p.binds) {
    const a = automation(v);
    if (a === "null-bind") add("null_bind", "block", `The bind on “${key}” presses opposite movement keys at once (a null bind / snap-tap script). CS2 blocks this on official servers.`);
    else if (a) add("multi_action", "block", `The bind on “${key}” triggers several game actions with one key (for example a jump-throw). CS2 blocks this on official servers.`);
    if (/^[+-](left|right)$/.test(v.trim())) add("turn_bind", "review", `“${key}” is bound to a turn command (+left/+right). A moderator checks these because they are used for spin binds.`);
  }
  for (const [name, v] of p.aliases) {
    const a = automation(v);
    if (a === "null-bind") add("null_bind", "block", `The alias “${name}” presses opposite movement keys at once (a null bind / snap-tap script). CS2 blocks this on official servers.`);
    else if (a) add("multi_action", "block", `The alias “${name}” triggers several game actions at once (for example a jump-throw). CS2 blocks this on official servers.`);
  }
  const loop = aliasCycle(p.aliases);
  if (loop) add("alias_loop", "block", `The alias “${loop}” calls itself through a chain of aliases (a looping script).`);
  if (p.aliases.size > ALIAS_MAX) add("alias_abuse", "block", `More than ${ALIAS_MAX} aliases: script packs are not accepted in the library.`);
  else if (p.aliases.size > ALIAS_REVIEW) add("alias_many", "review", `${p.aliases.size} aliases: a moderator checks large scripts before they are published.`);
  const chat = [...p.binds.values()].filter((v) => cmds(v).some((c) => c.name === "say" || c.name === "say_team")).length;
  if (chat > 3) add("chat_binds", "review", `${chat} binds send chat messages. A moderator checks chat binds before they are published.`);
  const serverOnly = [...names].filter((n) => BY_NAME.get(n)?.scope === "server");
  if (serverOnly.length) add("server_only", "info", `Server-side only, no effect unless you host: ${serverOnly.slice(0, 8).join(", ")}${serverOnly.length > 8 ? " …" : ""}.`);
  const unknown = [...names].filter((n) => !known(n) && !SYNTAX.has(n) && !p.aliases.has(n) && !/^[+-]/.test(n));
  if (unknown.length && names.size >= 4 && unknown.length / names.size > 0.4) add("unknown_many", "review", `Most commands (${unknown.length} of ${names.size}) are not in our verified CS2 reference. A moderator checks them first.`);
  else if (unknown.length) add("unknown", "info", `Not in our verified reference (may still be valid): ${unknown.slice(0, 8).join(", ")}${unknown.length > 8 ? " …" : ""}.`);
  if (recognised === 0 && names.size > 0) add("nothing_recognised", "review", "None of the commands are in our verified CS2 reference.");

  const hasCrosshair = crosshairFromText(text) !== null;
  if (input.type === "crosshair" && !hasCrosshair && !names.has("cl_crosshairstyle") && ![...names].some((n) => n.startsWith("cl_crosshair"))) {
    add("type_mismatch", "review", "Marked as a crosshair config but it contains no crosshair commands or share code.");
  }
  return { findings: f, blocked: f.some((x) => x.severity === "block"), needsReview: f.some((x) => x.severity === "review"), title, description, hasCrosshair };
}

/* ───────────────────────────── Ratings, indexing, slugs ───────────────────────────── */

export type LibraryRatingSummary = { enough: boolean; average: number | null; count: number; mine: number | null };

/** The real count is always shown; the average only from LIBRARY_RATING_MIN ratings. */
export function summarizeLibraryRatings(count: number, sum: number, mine: number | null = null): LibraryRatingSummary {
  const enough = count >= LIBRARY_RATING_MIN;
  return { enough, average: enough ? Math.round((sum / count) * 10) / 10 : null, count, mine };
}

/** Only approved configs with a useful description or a drawable crosshair are indexed. */
export function isIndexable(c: { status: string; description: string; hasCrosshair: boolean }): boolean {
  return c.status === "approved" && (c.description.trim().length >= INDEX_DESCRIPTION_MIN || c.hasCrosshair);
}

export function slugBase(title: string): string {
  return title.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "config";
}

/** Guess the type from the commands, to pre-select the publish form. */
export function guessType(text: string): LibraryType {
  const p = parseConfig(text);
  const keys = [...p.cvars.keys()];
  const has = (re: RegExp) => keys.filter((k) => re.test(k)).length;
  const buys = [...p.binds.values()].filter((v) => /\bbuy\b/.test(v)).length;
  if (/(^|\s)-(novid|console|fullscreen|freq|refresh|w|h|allow_third_party_software)\b/.test(text)) return "launch";
  if (buys >= 2 && buys >= p.binds.size / 2) return "buybinds";
  if (has(/^cl_crosshair/) >= 3 || SHARE_CODE_RE.test(text)) return "crosshair";
  if (has(/^viewmodel_|^cl_bob/) >= 2) return "viewmodel";
  if (has(/^cl_radar|^cl_hud_radar/) >= 2) return "radar";
  if (has(/^snd_|^volume$|^voice_/) >= 2) return "audio";
  if (keys.length <= 4 && has(/^sensitivity$|^zoom_sensitivity|^m_yaw|^m_pitch/) >= 1) return "sensitivity";
  if (p.binds.size >= 3 && p.binds.size >= keys.length) return "binds";
  return "autoexec";
}
