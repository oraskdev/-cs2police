import { db } from "./db";
import { JANUARY_FINAL } from "./giveaway-calendar";

// A future successor must never replace a started draw. A closed draw stays
// closed rather than silently reverting to an unrelated older promotion.
export async function selectGiveaway(slug?: string, now = new Date()) {
  if (slug !== undefined) {
    if (!slug || slug.length > 120) return null;
    return db.giveaway.findFirst({ where: { slug, status: { not: "DRAFT" }, startsAt: { lte: now } } });
  }
  const latest = await db.giveaway.findFirst({
    where: { status: { not: "DRAFT" }, startsAt: { lte: now } },
    orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
  });
  if (!latest) return db.giveaway.findFirst({ where: { status: "LIVE" }, orderBy: { startsAt: "asc" } });
  // The previously announced January finale is open alongside the two shorter rounds.
  if (latest.slug.startsWith("knife-gloves-2027-01-") && (latest.status !== "LIVE" || latest.endsAt <= now)) {
    return await db.giveaway.findFirst({
      where: { slug: JANUARY_FINAL, status: "LIVE", startsAt: { lte: now }, endsAt: { gt: now } },
    }) ?? latest;
  }
  return latest;
}
