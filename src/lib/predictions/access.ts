import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import type { Locale } from "@/i18n/config";
import { enabled, fetchForecast, type Forecast } from "./guessfc";
import { PASS, ULTIMATE, PREMIUM, FREE, utcStart } from "./plan";

type Client = Prisma.TransactionClient;
export async function lockAccount(tx: Client, id: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
}

// Queue purchased months after existing time, including prepaid switches between tiers.
export async function nextStart(tx: Client, userId: string, now: Date) {
  const latest = await tx.entitlement.findFirst({
    where: { userId, product: { in: [PASS, ULTIMATE] }, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  });
  return latest?.expiresAt ?? now;
}

export async function allowance(client: Client, userId: string, now: Date) {
  const passes = await client.entitlement.findMany({
    where: { userId, product: { in: [PASS, ULTIMATE] }, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { startsAt: "asc" },
    select: { product: true, startsAt: true, expiresAt: true },
  });
  const unlimited = passes.some((p) => p.product === ULTIMATE && p.startsAt <= now);
  let until = now;
  for (const p of passes) {
    if (p.product !== (unlimited ? ULTIMATE : PASS)) continue;
    if (p.startsAt > until) break;
    if (p.expiresAt && p.expiresAt > until) until = p.expiresAt;
  }
  const premium = until > now;
  const limit = premium ? PREMIUM : FREE;
  const used = await client.predictionRead.count({ where: { userId, openedAt: { gte: utcStart(now) } } });
  return {
    upcoming: passes
      .filter((p) => p.startsAt > now)
      .map((p) => ({
        plan: p.product === ULTIMATE ? "Ultimate" : "Premium",
        start: p.startsAt.toISOString(),
        end: p.expiresAt!.toISOString(),
      })),
    premium,
    unlimited,
    limit: unlimited ? null : limit,
    remaining: unlimited ? null : Math.max(0, limit - used),
    expiresAt: premium ? until.toISOString() : null,
  };
}

export async function unlock(userId: string, matchId: number, locale: Locale) {
  if (!enabled()) throw new HttpError(503, "Forecasts unavailable", "offline");
  const where = { userId_matchId: { userId, matchId: String(matchId) } };
  if (await db.predictionRead.findUnique({ where })) return;
  const before = await allowance(db, userId, new Date());
  if (before.remaining === 0) throw new HttpError(429, "Daily limit reached", "limit");
  if (!(await rateLimit("prediction:" + userId, 90, 60)).ok)
    throw new HttpError(429, "Please wait", "rate_limited");

  // Network I/O outside the transaction. Only a successfully persisted result consumes quota.
  const data = await fetchForecast(matchId, before.premium);
  await db.$transaction(async (tx) => {
    await lockAccount(tx, userId);
    if (await tx.predictionRead.findUnique({ where })) return;
    const now = new Date();
    const available = await allowance(tx, userId, now);
    if (available.remaining === 0 || available.premium !== before.premium)
      throw new HttpError(409, "Refresh allowance", "limit");
    const current = await tx.esportsMatch.findUnique({ where: { id: matchId } });
    if (
      Date.parse(data.beginAt) <= +now ||
      (current &&
        (current.status !== "not_started" ||
          current.teamIds.some((id) => !data.teamIds.includes(id)) ||
          (current.beginAt && current.beginAt <= now)))
    )
      throw new HttpError(409, "Match changed", "unavailable");
    await tx.predictionRead.create({
      data: { userId, matchId: String(matchId), openedAt: now, forecast: { ...data, locale } },
    });
  });
}

export async function personal(userId: string) {
  const reads = await db.predictionRead.findMany({ where: { userId }, orderBy: { openedAt: "desc" }, take: 100 });
  return {
    ...(await allowance(db, userId, new Date())),
    history: reads.map((row) => ({
      ...(row.forecast as Forecast & { locale: Locale }),
      openedAt: row.openedAt.toISOString(),
    })),
  };
}
