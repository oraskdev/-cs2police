import { z } from "zod";
import type { ApiKey, User } from "@prisma/client";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { HttpError } from "./session";
import { rateLimit } from "./ratelimit";

export const API_KEY_PREFIX = "cs2p_";
export const API_KEY_MAX_PER_USER = 5;
/** `cs2p_` + 43 base64url characters (256 random bits). */
export const API_KEY_RE = /^cs2p_[A-Za-z0-9_-]{43}$/;

const Name = z.string().trim().min(2, "Give the key a name of at least 2 characters.").max(60, "Keep the name to 60 characters or fewer.");

export type ApiKeyView = { id: string; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null; revokedAt: Date | null; revokedReason: string | null; requestsTotal: number; requestsToday: number };

const utcDay = () => new Date().toISOString().slice(0, 10);

export function viewKey(k: ApiKey): ApiKeyView {
  return { id: k.id, name: k.name, prefix: `${API_KEY_PREFIX}${k.prefix}`, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, revokedAt: k.revokedAt, revokedReason: k.revokedReason, requestsTotal: k.requestsTotal, requestsToday: k.requestsDay === utcDay() ? k.requestsToday : 0 };
}

/**
 * Creates a key and returns the plain value exactly once. Only its SHA-256 hash and the first 8 characters of
 * the random part are stored, so the key cannot be shown again or recovered from the database.
 */
export async function createApiKey(user: Pick<User, "id" | "state">, rawName: string): Promise<{ key: string; view: ApiKeyView }> {
  if (user.state !== "ACTIVE") throw new HttpError(403, "This account cannot create API keys.", "account_inactive");
  const name = Name.safeParse(rawName);
  if (!name.success) throw new HttpError(400, name.error.issues[0]?.message ?? "Invalid name.", "validation");
  const active = await db.apiKey.count({ where: { userId: user.id, revokedAt: null } });
  if (active >= API_KEY_MAX_PER_USER) throw new HttpError(409, `You can have up to ${API_KEY_MAX_PER_USER} active API keys. Revoke one first.`, "limit");
  const rl = await rateLimit(`apikey-create:${user.id}`, 10, 86400);
  if (!rl.ok) throw new HttpError(429, "Too many keys created today. Try again tomorrow.", "rate_limited");
  const secret = randomToken(32);
  const key = `${API_KEY_PREFIX}${secret}`;
  const row = await db.apiKey.create({ data: { userId: user.id, name: name.data, prefix: secret.slice(0, 8), keyHash: sha256(key) } });
  return { key, view: viewKey(row) };
}

/** Active keys first, then the most recently revoked ones (kept so the owner can see what happened to a key). */
export async function listApiKeys(userId: string): Promise<ApiKeyView[]> {
  const rows = await db.apiKey.findMany({ where: { userId }, orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }], take: 25 });
  return rows.map(viewKey);
}

/** Owner-scoped revoke: another account's key id is a 404. Revoking twice is a no-op. */
export async function revokeApiKey(userId: string, id: string): Promise<void> {
  const k = await db.apiKey.findFirst({ where: { id, userId } });
  if (!k) throw new HttpError(404, "API key not found.", "not_found");
  if (!k.revokedAt) await db.apiKey.update({ where: { id: k.id }, data: { revokedAt: new Date(), revokedReason: "Revoked by the key owner" } });
}

/* ─────────────────────────────── Admin ─────────────────────────────── */

export type AdminKeyRow = ApiKeyView & { userId: string; owner: { id: string; personaName: string; steamId: string; state: string } | null };

export async function adminListApiKeys(f: { status?: "active" | "revoked" | ""; q?: string }, take = 200): Promise<{ rows: AdminKeyRow[]; total: number; active: number; requestsToday: number }> {
  const q = (f.q ?? "").trim();
  const where = {
    ...(f.status === "active" ? { revokedAt: null } : f.status === "revoked" ? { revokedAt: { not: null } } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { prefix: { startsWith: q.replace(/^cs2p_/, "") } }] } : {}),
  };
  const [rows, total, active, today] = await Promise.all([
    db.apiKey.findMany({ where, orderBy: [{ lastUsedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }], take }),
    db.apiKey.count({ where }),
    db.apiKey.count({ where: { revokedAt: null } }),
    db.apiKey.aggregate({ where: { requestsDay: utcDay() }, _sum: { requestsToday: true } }),
  ]);
  const owners = rows.length ? await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, personaName: true, steamId: true, state: true } }) : [];
  const byId = new Map(owners.map((o) => [o.id, o]));
  return { rows: rows.map((r) => ({ ...viewKey(r), userId: r.userId, owner: byId.get(r.userId) ?? null })), total, active, requestsToday: today._sum.requestsToday ?? 0 };
}

export async function adminRevokeApiKey(id: string, reason: string) {
  const k = await db.apiKey.findUnique({ where: { id } });
  if (!k) throw new HttpError(404, "API key not found.", "not_found");
  if (k.revokedAt) throw new HttpError(409, "This key is already revoked.", "already");
  const after = await db.apiKey.update({ where: { id }, data: { revokedAt: new Date(), revokedReason: `Revoked by staff: ${reason}`.slice(0, 500) } });
  // The audit trail gets the display prefix only. Neither the key nor its hash is ever logged.
  return { before: { name: k.name, prefix: `${API_KEY_PREFIX}${k.prefix}`, userId: k.userId, revokedAt: null }, after: { revokedAt: after.revokedAt } };
}
