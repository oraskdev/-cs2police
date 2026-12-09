import { PrismaClient } from "@prisma/client";

/**
 * The production database is a small instance (256 MB RAM). Prisma's default pool (2 × CPUs + 1) let pages that fire
 * many queries at once (admin analytics runs ~25 in parallel) open ~20 backends, and Postgres was killed for memory.
 * Cap the pool unless the URL sets its own limit; extra queries wait in Prisma's queue instead.
 */
export const DB_CONNECTION_LIMIT = 5;
export function pooledUrl(raw: string | undefined, limit = DB_CONNECTION_LIMIT): string | undefined {
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", String(limit));
    if (!u.searchParams.has("pool_timeout")) u.searchParams.set("pool_timeout", "20");
    return u.toString();
  } catch {
    return raw;
  }
}

const g = globalThis as unknown as { __prisma?: PrismaClient };
const url = pooledUrl(process.env.DATABASE_URL);
export const db: PrismaClient = g.__prisma ?? new PrismaClient({ log: ["warn", "error"], ...(url ? { datasourceUrl: url } : {}) });
if (process.env.NODE_ENV !== "production") g.__prisma = db;
