/**
 * Cloud Config Vault: version history, restore, compare, duplicate, import/export and opt-in sharing
 * for configs saved to an account. Uploaded config text is only ever stored and parsed as text; it is
 * never executed. Every query is scoped to the owner's user id.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { SAVED_CONFIG_MAX, SAVED_CONFIG_MAX_BYTES } from "@/lib/account";
import { COMMANDS, VERIFIED_BUILD } from "@/content/commands";
import { diffConfigs, parseConfig, type DiffResult } from "@/tools/config/diff.logic";

export const VAULT_TOOL = "config-vault";
export const VERSIONS_KEPT = 20;

export const CFG_TEXT = z.string().refine((s) => Buffer.byteLength(s, "utf8") <= SAVED_CONFIG_MAX_BYTES, "too_large").refine((s) => !s.includes("\u0000"), "must be plain text");
export const IMPORT_SCHEMA = z.object({
  name: z.string().trim().min(1).max(60),
  text: CFG_TEXT.refine((s) => s.trim().length > 0, "is empty"),
}).strict();
export const UPDATE_SCHEMA = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  text: CFG_TEXT.optional(),
  /** Replacement data for tool presets (not text configs), e.g. a saved match-prep routine. */
  data: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((v) => v.name !== undefined || v.text !== undefined || v.data !== undefined, "nothing to change").refine((v) => !(v.text !== undefined && v.data !== undefined), "send text or data, not both");

type Row = { id: string; userId: string; tool: string; name: string; data: Prisma.JsonValue; version: number; shareId: string | null; sharedAt: Date | null; createdAt: Date; updatedAt: Date };

/** The editable text of a stored config: `.text` for vault/cfg entries, pretty JSON for tool presets. */
export function configText(data: unknown): string {
  if (data && typeof data === "object" && !Array.isArray(data) && typeof (data as { text?: unknown }).text === "string") return (data as { text: string }).text;
  return JSON.stringify(data ?? null, null, 2);
}
export const isTextConfig = (data: unknown) => !!data && typeof data === "object" && typeof (data as { text?: unknown }).text === "string";

function invalid(issues: { path: PropertyKey[]; message: string }[]): never {
  if (issues.some((i) => i.message === "too_large")) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  throw new HttpError(400, issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "), "validation");
}

function size(data: unknown): number {
  return Buffer.byteLength(JSON.stringify(data), "utf8");
}

export function publicView(c: Row) {
  return {
    id: c.id, tool: c.tool, name: c.name, version: c.version, text: configText(c.data), textual: isTextConfig(c.data),
    shared: !!c.shareId, shareId: c.shareId, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString(),
  };
}

async function owned(userId: string, id: string): Promise<Row> {
  const c = await db.savedConfig.findFirst({ where: { id, userId } });
  if (!c) throw new HttpError(404, "Saved configuration not found.", "not_found");
  return c;
}

async function ensureRoom(userId: string) {
  const n = await db.savedConfig.count({ where: { userId } });
  if (n >= SAVED_CONFIG_MAX) throw new HttpError(409, `You can keep up to ${SAVED_CONFIG_MAX} saved configurations. Delete one to save another.`, "saved_config_limit");
}

export async function getConfig(userId: string, id: string) {
  const c = await owned(userId, id);
  const versions = await db.configVersion.findMany({ where: { configId: id }, orderBy: { version: "desc" }, select: { version: true, name: true, createdAt: true } });
  return { ...publicView(c), versions: versions.map((v) => ({ version: v.version, name: v.name, createdAt: v.createdAt.toISOString() })) };
}

export async function importConfig(userId: string, input: unknown) {
  const p = IMPORT_SCHEMA.safeParse(input);
  if (!p.success) invalid(p.error.issues);
  const data = { text: p.data.text.replace(/\r\n/g, "\n") };
  if (size(data) > SAVED_CONFIG_MAX_BYTES + 64) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  await ensureRoom(userId);
  const c = await db.savedConfig.create({ data: { userId, tool: VAULT_TOOL, name: p.data.name, data } });
  return publicView(c);
}

/** Saves a new version. The previous content is kept in ConfigVersion (newest 20). */
export async function updateConfig(userId: string, id: string, input: unknown) {
  const p = UPDATE_SCHEMA.safeParse(input);
  if (!p.success) invalid(p.error.issues);
  const c = await owned(userId, id);
  if (p.data.text !== undefined && !isTextConfig(c.data)) throw new HttpError(409, "This preset was saved by a tool. Open the tool to change it, or duplicate it into the vault as text.", "not_text");
  if (p.data.data !== undefined && isTextConfig(c.data)) throw new HttpError(409, "Text configs are changed with text.", "is_text");
  if (p.data.data !== undefined && size(p.data.data) > SAVED_CONFIG_MAX_BYTES) throw new HttpError(413, "That configuration is too large to save (8 KB maximum).", "too_large");
  const data = p.data.text !== undefined ? { text: p.data.text.replace(/\r\n/g, "\n") } : p.data.data !== undefined ? (p.data.data as Prisma.JsonValue) : c.data;
  const name = p.data.name ?? c.name;
  if (name === c.name && JSON.stringify(data) === JSON.stringify(c.data)) return getConfig(userId, id);
  return db.$transaction(async (tx) => {
    await tx.configVersion.create({ data: { configId: c.id, version: c.version, name: c.name, data: c.data as Prisma.InputJsonValue } });
    const stale = await tx.configVersion.findMany({ where: { configId: c.id }, orderBy: { version: "desc" }, skip: VERSIONS_KEPT, select: { id: true } });
    if (stale.length) await tx.configVersion.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
    // Optimistic check: the row must still be at the version we read.
    const r = await tx.savedConfig.updateMany({ where: { id: c.id, userId, version: c.version }, data: { name, data: data as Prisma.InputJsonValue, version: c.version + 1 } });
    if (r.count === 0) throw new HttpError(409, "This configuration changed in another tab. Reload and try again.", "conflict");
    return null;
  }).then(() => getConfig(userId, id));
}

export async function getVersion(userId: string, id: string, version: number) {
  const c = await owned(userId, id);
  if (version === c.version) return { version, name: c.name, text: configText(c.data), current: true };
  const v = await db.configVersion.findUnique({ where: { configId_version: { configId: c.id, version } } });
  if (!v) throw new HttpError(404, "That version is no longer kept.", "not_found");
  return { version, name: v.name, text: configText(v.data), current: false };
}

/** Restoring is itself a new version, so it can be undone. */
export async function restoreVersion(userId: string, id: string, version: number) {
  const c = await owned(userId, id);
  if (version === c.version) return getConfig(userId, id);
  const v = await db.configVersion.findUnique({ where: { configId_version: { configId: c.id, version } } });
  if (!v) throw new HttpError(404, "That version is no longer kept.", "not_found");
  return db.$transaction(async (tx) => {
    await tx.configVersion.create({ data: { configId: c.id, version: c.version, name: c.name, data: c.data as Prisma.InputJsonValue } });
    const r = await tx.savedConfig.updateMany({ where: { id: c.id, userId, version: c.version }, data: { name: v.name, data: v.data as Prisma.InputJsonValue, version: c.version + 1 } });
    if (r.count === 0) throw new HttpError(409, "This configuration changed in another tab. Reload and try again.", "conflict");
  }).then(() => getConfig(userId, id));
}

export async function compareVersions(userId: string, id: string, a: number, b: number): Promise<DiffResult & { a: number; b: number }> {
  const [va, vb] = await Promise.all([getVersion(userId, id, a), getVersion(userId, id, b)]);
  return { ...diffConfigs(va.text, vb.text), a, b };
}

export async function duplicateConfig(userId: string, id: string) {
  const c = await owned(userId, id);
  await ensureRoom(userId);
  const name = `${c.name.slice(0, 52)} (copy)`;
  const d = await db.savedConfig.create({ data: { userId, tool: c.tool, name, data: c.data as Prisma.InputJsonValue } });
  return publicView(d);
}

/** Sharing is off by default. Turning it on creates an unguessable link; turning it off revokes it. */
export async function setSharing(userId: string, id: string, on: boolean) {
  const c = await owned(userId, id);
  if (on && !c.shareId) {
    if (!isTextConfig(c.data)) throw new HttpError(409, "Only text configs from the vault can be shared.", "not_text");
    await db.savedConfig.update({ where: { id: c.id }, data: { shareId: randomBytes(12).toString("base64url"), sharedAt: new Date() } });
  } else if (!on && c.shareId) {
    await db.savedConfig.update({ where: { id: c.id }, data: { shareId: null, sharedAt: null } });
  }
  return getConfig(userId, id);
}

/** Read-only public view. Exposes the config text and name only: no owner, no history. */
export async function sharedConfig(shareId: string) {
  if (!/^[A-Za-z0-9_-]{16}$/.test(shareId)) return null;
  const c = await db.savedConfig.findUnique({ where: { shareId } });
  if (!c || !isTextConfig(c.data)) return null;
  return { name: c.name, text: configText(c.data), version: c.version, updatedAt: c.updatedAt.toISOString() };
}

/* ───────────── Compatibility review against the verified command reference ───────────── */

const BY_NAME = new Map(COMMANDS.map((c) => [c.name.toLowerCase(), c]));
/** Config syntax the reference does not list as commands but CS2 accepts. */
const SYNTAX = new Set(["bind", "unbind", "unbindall", "alias", "exec", "execifexists", "echo", "host_writeconfig"]);

export type Compat = {
  build: string; checkedAgainst: number;
  verified: { name: string; slug: string; value?: string; defaultValue?: string }[];
  cheats: { name: string; slug: string }[];
  server: { name: string; slug: string }[];
  unknown: string[];
  binds: number; aliases: number; skipped: number;
};

export function compatibility(text: string): Compat {
  const p = parseConfig(text);
  const names: { name: string; value?: string }[] = [...p.cvars].map(([name, value]) => ({ name, value }));
  for (const cmd of p.commands) names.push({ name: cmd.split(" ")[0] });
  const out: Compat = { build: VERIFIED_BUILD.patch, checkedAgainst: COMMANDS.length, verified: [], cheats: [], server: [], unknown: [], binds: p.binds.size, aliases: p.aliases.size, skipped: p.skipped };
  const aliasNames = new Set(p.aliases.keys());
  for (const { name, value } of names) {
    if (SYNTAX.has(name) || aliasNames.has(name)) continue;
    const e = BY_NAME.get(name);
    if (!e) { out.unknown.push(name); continue; }
    out.verified.push({ name: e.name, slug: e.slug, value, defaultValue: e.defaultValue });
    if (e.requiresCheats) out.cheats.push({ name: e.name, slug: e.slug });
    if (e.scope === "server") out.server.push({ name: e.name, slug: e.slug });
  }
  out.unknown = [...new Set(out.unknown)].sort();
  return out;
}
