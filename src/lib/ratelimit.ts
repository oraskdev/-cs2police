import { db } from "./db";

export type RateResult = { ok: boolean; remaining: number; resetAt: Date };

/** Fixed-window rate limiter backed by PostgreSQL (atomic upsert, safe across instances). */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<RateResult> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSec * 1000);
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count", "resetAt"`;
  const r = rows[0];
  return { ok: r.count <= limit, remaining: Math.max(0, limit - r.count), resetAt: r.resetAt };
}
