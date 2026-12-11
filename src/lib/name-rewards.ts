import { Prisma } from "@prisma/client";
import type { NameRewardMember, User } from "@prisma/client";
import { db } from "./db";
import { audit } from "./audit";
import { hmac, encrypt, decrypt } from "./crypto";
import { HttpError } from "./session";
import { fetchSummaries } from "./steam/api";
import { isSteamId64 } from "./steam/ids";
import { SUPPORTER_TAG } from "./supporter";
import { hasBonusTag, parseTradeUrl } from "./giveaway";
import { rateLimit } from "./ratelimit";

export const HOUR = 3600000;
export const TARGET = 168 * HOUR;
type Observation = "match" | "missing" | "unknown";
type Actor = Pick<User, "id" | "role">;

function tag(name: string | undefined, requiredTag: string): Observation {
  if (!name?.trim()) return "unknown";
  return hasBonusTag(name, requiredTag) ? "match" : "missing";
}

/** Only intervals bounded by successful checks count. Older or repeated observations never advance a balance. */
export function measure(row: Pick<NameRewardMember,"progressMs" | "observation" | "checkedAt">, observation: Observation, now: Date) {
  const elapsed = now.getTime() - row.checkedAt.getTime();
  if (elapsed <= 0) return row.progressMs;
  if (observation === "missing") return 0;
  if (observation !== "match" || row.observation !== "match" || elapsed > HOUR * 1.5) return row.progressMs;
  return row.progressMs + elapsed;
}

const enrollmentClosed = () => new HttpError(409, "New enrollments are paused.", "enrollment_closed");
const used = () => new HttpError(409, "This Steam account has already enrolled.", "used");

export async function rewardStatus(userId?: string) {
  const [program, place] = await Promise.all([
    db.nameRewardProgram.findUniqueOrThrow({ where: { id: 1 } }),
    userId ? db.nameRewardMember.findUnique({ where: { userId }, select: {
      number: true, requiredTag: true, checkedAt: true, observation: true, progressMs: true, completedCycles: true,
      claims: { orderBy: { cycle: "desc" }, take: 5, select: {
        cycle: true, earnedAt: true, requestedAt: true, deliveredAt: true, offerId: true, skin: true, steamPriceCents: true, priceDate: true,
      } },
      _count: { select: { claims: { where: { requestedAt: null } } } },
    } }) : null,
  ]);
  const next = place && place._count.claims > 0 ? await db.nameRewardClaim.findFirst({
    where: { memberNumber: place.number, requestedAt: null }, orderBy: { cycle: "asc" }, select: { cycle: true },
  }) : null;
  return { open: program.open, place, nextCycle: next?.cycle ?? null };
}

export async function setEnrollment(actor: Actor, open: boolean) {
  if (actor.role !== "OWNER") throw new HttpError(403, "Only the owner can change enrollment.", "forbidden");
  await db.$transaction(async (tx) => {
    await tx.nameRewardProgram.update({ where: { id: 1 }, data: { open } });
    await audit({ actorId: actor.id, actorRole: actor.role, action: "name_reward.enrollment", after: { open } }, tx);
  });
}

export async function enrollReward(user: Pick<User,"id" | "steamId">) {
  if (!isSteamId64(user.steamId)) throw new HttpError(403, "A linked Steam account is required.", "steam_required");
  const accountKey = hmac(user.steamId, "name-reward-pilot");
  const identity = { OR: [{ userId: user.id }, { accountKey }] };
  const existing = await db.nameRewardMember.findFirst({ where: identity });
  if (existing?.userId === user.id) return;
  if (existing) throw used();
  if (!(await db.nameRewardProgram.findUniqueOrThrow({ where: { id: 1 } })).open) throw enrollmentClosed();
  if (!(await rateLimit("reward-enroll:" + user.id, 6, 600)).ok) throw new HttpError(429, "Try again in ten minutes.", "rate_limited");
  const names = await fetchSummaries([user.steamId]).catch(() => []);
  const outcome = tag(names.find((n) => n.steamId === user.steamId)?.personaName, SUPPORTER_TAG);
  if (outcome === "unknown") throw new HttpError(503, "Steam could not verify your name. Try again shortly.", "steam_unavailable");
  if (outcome === "missing") throw new HttpError(409, `Add ${SUPPORTER_TAG} to your Steam display name, save it, then try again.`, "tag_missing");
  await db.$transaction(async (tx) => {
    // Serialize enrollment with owner changes. A verification started before a pause must still pass this check.
    const [program] = await tx.$queryRaw<{ open: boolean }[]>`SELECT "open" FROM "NameRewardProgram" WHERE id = 1 FOR UPDATE`;
    const prior = await tx.nameRewardMember.findFirst({ where: identity });
    if (prior?.userId === user.id) return;
    if (prior) throw used();
    if (!program?.open) throw enrollmentClosed();
    const now = new Date();
    await tx.nameRewardMember.create({ data: {
      userId: user.id, accountKey, requiredTag: SUPPORTER_TAG, checkedAt: now, nextCheckAt: new Date(+now + HOUR), observation: "match",
    } });
  });
}

export async function observeRewards() {
  const cutoff = new Date();
  let earned = 0, unavailableCount = 0, checked = 0;
  while (true) {
    const rows = await db.nameRewardMember.findMany({
      where: { nextCheckAt: { lte: cutoff }, user: { state: "ACTIVE" } },
      include: { user: { select: { steamId: true } } }, orderBy: [{ nextCheckAt: "asc" }, { number: "asc" }], take: 100,
    });
    if (!rows.length) break;
    const profiles = await fetchSummaries(rows.map((r) => r.user!.steamId)).catch(() => []);
    const names = new Map(profiles.map((p) => [p.steamId, p.personaName]));
    const now = new Date();
    for (const row of rows) {
      const observation = tag(names.get(row.user!.steamId), row.requiredTag);
      const progressMs = measure(row, observation, now);
      const vested = progressMs >= TARGET;
      const changed = await db.$transaction(async (tx) => {
        const result = await tx.nameRewardMember.updateMany({
          where: { number: row.number, revision: row.revision, userId: row.userId },
          data: {
            progressMs: vested ? progressMs - TARGET : progressMs,
            completedCycles: { increment: vested ? 1 : 0 }, observation, checkedAt: now,
            revision: { increment: 1 }, nextCheckAt: new Date(+now + (observation === "unknown" ? HOUR / 4 : HOUR)),
          },
        });
        if (result.count && vested) await tx.nameRewardClaim.create({
          data: { memberNumber: row.number, cycle: row.completedCycles + 1, earnedAt: now },
        });
        return result.count;
      });
      if (!changed) continue;
      checked++;
      if (vested) earned++;
      if (observation === "unknown") unavailableCount++;
    }
  }
  return { checked, unavailable: unavailableCount, earned };
}

export async function requestSkin(user: Pick<User,"id" | "steamId">, url: string, cycle = 1) {
  const trade = parseTradeUrl(url, user.steamId);
  const where = { member: { userId: user.id }, cycle };
  const result = await db.nameRewardClaim.updateMany({
    where: { ...where, requestedAt: null }, data: { requestedAt: new Date(), tradeUrlEnc: encrypt(trade) },
  });
  if (!result.count && !await db.nameRewardClaim.count({ where: { ...where, requestedAt: { not: null } } }))
    throw new HttpError(409, "Complete the seven-day earning period before requesting its skin.", "not_earned");
}

export async function revealRewardTrade(actor: Actor, number: number, cycle = 1) {
  const claim = await db.nameRewardClaim.findUnique({ where: { memberNumber_cycle: { memberNumber: number, cycle } } });
  if (!claim?.requestedAt || !claim.tradeUrlEnc || claim.deliveredAt) throw new HttpError(409, "No pending delivery for this reward.", "not_requested");
  await audit({ actorId: actor.id, actorRole: actor.role, action: "name_reward.reveal_trade", subjectId: String(number), after: { cycle } });
  return decrypt(claim.tradeUrlEnc);
}

type Delivery = { offerId: string; skin: string; steamPriceCents: number; priceDate: string };

export async function fulfillReward(actor: Actor, number: number, delivery: Delivery, cycle = 1) {
  const priceDate = new Date(delivery.priceDate + "T00:00:00Z");
  const { offerId, skin, steamPriceCents } = delivery;
  try {
    await db.$transaction(async (tx) => {
      const member = await tx.nameRewardClaim.findUnique({ where: { memberNumber_cycle: { memberNumber: number, cycle } } });
      if (!member?.requestedAt) throw new HttpError(409, "Only a requested reward can be delivered.", "not_requested");
      if (member.deliveredAt && member.offerId === offerId) return;
      if (delivery.priceDate < member.requestedAt.toISOString().slice(0, 10) || priceDate > new Date()) {
        throw new HttpError(400, "Use the day the item was sent, between the request date and today (UTC).", "price_date");
      }
      const changed = await tx.nameRewardClaim.updateMany({ where: { memberNumber: number, cycle, deliveredAt: null }, data: {
        deliveredAt: new Date(), offerId, skin, steamPriceCents, priceDate, tradeUrlEnc: null,
      } });
      if (!changed.count) {
        if (await tx.nameRewardClaim.count({ where: { memberNumber: number, cycle, offerId } })) return;
        throw new HttpError(409, "This reward has already been delivered.", "delivered");
      }
      await audit({ actorId: actor.id, actorRole: actor.role, action: "name_reward.delivered", subjectId: String(number), after: { ...delivery, cycle } }, tx);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "That trade offer already settled another reward.", "offer_used");
    }
    throw error;
  }
}
