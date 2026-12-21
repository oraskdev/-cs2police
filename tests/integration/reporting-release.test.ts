import { expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { handlers } from "@/lib/jobs/handlers";
import { fulfil } from "@/lib/payments/orders";

const targetSteamId = "76561198234567894";
vi.mock("@/lib/env", async orig => {
  const actual = await orig<typeof import("@/lib/env")>();
  return { ...actual, env: { ...actual.env, steamApiKey: "test" } };
});
vi.mock("@/lib/steam/api", async orig => ({
  ...await orig<typeof import("@/lib/steam/api")>(),
  fetchBans: async (ids: string[]) => ids.includes("76561198234567894") ? [{
    steamId: "76561198234567894", numberOfVacBans: 1, numberOfGameBans: 0, communityBanned: false, economyBan: "none",
  }] : [],
}));

it("compares each due watch separately, leaves other watches untouched and baselines a purchase", async () => {
  const users = await Promise.all([1,2,3,4].map(i => db.user.create({ data: { steamId: "7656119823456788" + i, personaName: "report test" } })));
  const ids = users.map(x => x.id);
  const now = new Date();
  const old = new Date(now.getTime() - 7 * 86400000);
  const poll = () => handlers["watchlist.poll"]({}, {} as never);
  try {
    await db.watchlistItem.createMany({ data: ids.slice(0, 3).map((userId, i) => ({
      userId, targetSteamId, lastBans: { vac: i === 1 ? 1 : 0, game: 0, community: false, economy: "none" },
      lastCheckedAt: i === 2 ? now : old,
    })) });
    await Promise.all([poll(), poll()]);
    const notices = await db.notification.findMany({ where: { userId: { in: ids }, type: "ban_change" } });
    expect(notices.map(n => n.userId)).toEqual([ids[0]]);
    expect(notices[0].body).toContain("vac 0 → 1");
    expect(notices[0].subject).toContain("Watchlist");
    const other = await db.watchlistItem.findFirstOrThrow({ where: { userId: ids[2] } });
    expect(other.lastCheckedAt).toEqual(now);
    expect(other.lastBans).toMatchObject({ vac: 0 });
    const c = await db.case.create({ data: { publicId: "CSP-RTEST0001", reporterId: ids[3], targetSteamId, reason: "griefing" } });
    const order = await db.order.create({ data: { publicId: "ORD-RTEST0001", userId: ids[3], product: "enhanced_report", priceUsdCents: 321, monitoringDays: 13, caseId: c.id } });
    await fulfil(order.id);
    await fulfil(order.id);
    const paid = await db.watchlistItem.findFirstOrThrow({ where: { userId: ids[3] } });
    expect(paid.lastBans).toMatchObject({ vac: 1 });
    expect(paid.lastCheckedAt).toBeTruthy();
    expect(paid.expiresAt!.getTime() - now.getTime()).toBeCloseTo(13 * 86400000, -5);
    const receipt = await db.notification.findMany({ where: { userId: ids[3] } });
    expect(receipt).toHaveLength(1);
    expect(receipt[0].subject).toContain("13 days");
    expect(receipt[0].body).toContain("3.21");
  } finally {
    await db.banObservation.deleteMany({ where: { steamId: targetSteamId } });
    await db.entitlement.deleteMany({ where: { userId: ids[3] } });
    await db.order.deleteMany({ where: { userId: ids[3] } });
    await db.case.deleteMany({ where: { reporterId: ids[3] } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
});
