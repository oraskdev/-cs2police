import { Prisma } from "@prisma/client";
import { db } from "../db";

/** A failed send may be retried by later job runs this many times in total. */
export const MAX_DISPATCH_ATTEMPTS = 3;

/**
 * Claims an idempotency key before sending. Exactly one caller wins, even with several workers running the same job
 * concurrently (unique index on `key`). A FAILED dispatch can be re-claimed until MAX_DISPATCH_ATTEMPTS.
 */
export async function claimDispatch(key: string, userId: string, topic: string): Promise<boolean> {
  try {
    await db.notificationDispatch.create({ data: { key, userId, topic } });
    return true;
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
  }
  const r = await db.notificationDispatch.updateMany({ where: { key, status: "FAILED", attempts: { lt: MAX_DISPATCH_ATTEMPTS } }, data: { status: "PENDING", attempts: { increment: 1 } } });
  return r.count === 1;
}

export async function finishDispatch(key: string, status: "SENT" | "SKIPPED" | "FAILED", detail?: string) {
  await db.notificationDispatch.updateMany({ where: { key }, data: { status, detail: detail?.slice(0, 300) ?? null } });
}

/** Keys that already exist (any status), to avoid needless work before claiming. */
export async function existingKeys(keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = await db.notificationDispatch.findMany({ where: { key: { in: keys } }, select: { key: true, status: true, attempts: true } });
  return new Set(rows.filter((r) => !(r.status === "FAILED" && r.attempts < MAX_DISPATCH_ATTEMPTS)).map((r) => r.key));
}

/** Ledger rows only need to outlive the day/match they guard. */
export async function pruneDispatches(olderThanDays = 30): Promise<number> {
  const r = await db.notificationDispatch.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - olderThanDays * 86400_000) } } });
  return r.count;
}
