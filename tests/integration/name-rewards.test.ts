import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { accountIdToSteamId64 } from "@/lib/steam/ids";
import { fetchSummaries, type SteamSummary } from "@/lib/steam/api";
import { enrollReward, fulfillReward, HOUR, measure, observeRewards, requestSkin, rewardStatus, setEnrollment, TARGET } from "@/lib/name-rewards";
vi.mock("@/lib/steam/api", () => ({ fetchSummaries: vi.fn() }));
const accountIds = Array.from({ length: 104 }, (_, i) => 650021000 + i);
const steamIds = accountIds.map(accountIdToSteamId64);
const profile = (steamId: string) => ({ steamId, personaName: "Player | Cs2Police.CoM" } as SteamSummary);
const owner = { id: "name-reward-test-0", role: "OWNER" } as const;
const member = { id: "name-reward-test-1", steamId: steamIds[1] };
const newcomer = { id: "name-reward-test-2", steamId: steamIds[2] };
const prefix = "name-reward-test-";
const trade = "https://steamcommunity.com/tradeoffer/new/?partner=" + accountIds[1] + "&token=abcdefgh";
async function clean() {
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "reward-enroll:" + prefix } } });
  await db.nameRewardMember.deleteMany({ where: { userId: { startsWith: prefix } } });
  await db.user.deleteMany({ where: { id: { startsWith: prefix } } });
  await db.nameRewardProgram.update({ where: { id: 1 }, data: { open: true } });
}
beforeAll(async () => {
  await clean();
  await db.user.createMany({ data: steamIds.map((steamId, i) => ({ id: prefix + i, steamId, personaName: "Player" })) });
  vi.mocked(fetchSummaries).mockImplementation(async (ids) => ids.map(profile));
});
afterAll(clean);

it("stops unverified intervals and resets only an observed missing tag", () => {
  const row = { progressMs: 55 * HOUR, observation: "match", checkedAt: new Date(0) };
  expect(measure(row, "unknown", new Date(HOUR))).toBe(row.progressMs);
  expect(measure({ ...row, observation: "unknown" }, "match", new Date(HOUR))).toBe(row.progressMs);
  expect(measure(row, "match", new Date(5 * HOUR))).toBe(row.progressMs);
  expect(measure(row, "missing", new Date(HOUR))).toBe(0);
  expect(measure(row, "match", new Date(HOUR))).toBe(56 * HOUR);
});

it("requires the full domain at signup", async () => {
  for (const name of ["Player | CS2Police", "Player | CS2PoliceXcom"]) {
    vi.mocked(fetchSummaries).mockResolvedValueOnce([{ ...profile(member.steamId), personaName: name }]);
    await expect(enrollReward(member)).rejects.toMatchObject({ code: "tag_missing" });
  }
});

it("closes to newcomers mid-verification, vests recurring rewards and settles each claim once, and reopens", async () => {
  await Promise.all([enrollReward(member), enrollReward(member)]);
  await expect(requestSkin(member, trade)).rejects.toMatchObject({ code: "not_earned" });
  await expect(setEnrollment({ ...owner, role: "ADMIN" }, false)).rejects.toMatchObject({ status: 403 });
  vi.mocked(fetchSummaries).mockImplementationOnce(async ids => {
    await setEnrollment(owner, false);
    return ids.map(profile);
  });
  await expect(enrollReward(newcomer)).rejects.toMatchObject({ code: "enrollment_closed" });
  await enrollReward(member);
  await expect(enrollReward(newcomer)).rejects.toMatchObject({ code: "enrollment_closed" });
  await db.nameRewardMember.update({ where: { userId: member.id }, data: { checkedAt: new Date(Date.now() - HOUR), nextCheckAt: new Date(0), progressMs: TARGET - HOUR } });
  await Promise.all([observeRewards(), observeRewards()]);
  const { place, open } = await rewardStatus(member.id);
  expect(open).toBe(false);
  expect(place?.requiredTag).toBe("CS2Police.com");
  expect(place?.claims[0].earnedAt).toBeTruthy();
  expect(place?.completedCycles).toBe(1);
  expect(place!.progressMs).toBeLessThan(HOUR);
  expect(place?._count.claims).toBe(1);
  await Promise.all([requestSkin(member, trade), requestSkin(member, trade)]);
  // Keep earning through fulfillment delays and while new enrollment is paused.
  await db.nameRewardMember.update({ where: { userId: member.id }, data: {
    checkedAt: new Date(Date.now() - HOUR), nextCheckAt: new Date(0), progressMs: TARGET - HOUR + 1800000,
  } });
  await Promise.all([observeRewards(), observeRewards()]);
  const second = await rewardStatus(member.id);
  expect(second.place?.completedCycles).toBe(2);
  expect(second.nextCycle).toBe(2);
  expect(second.place!.progressMs).toBeGreaterThanOrEqual(1800000);
  expect(second.place!.progressMs).toBeLessThan(HOUR);
  await requestSkin(member, trade, 1);
  expect((await rewardStatus(member.id)).nextCycle).toBe(2);
  const delivery = { offerId: "900001111", skin: "Sample skin (Field-Tested)", steamPriceCents: 166, priceDate: new Date().toISOString().slice(0, 10) };
  await Promise.all([fulfillReward(owner, place!.number, delivery), fulfillReward(owner, place!.number, delivery)]);
  expect((await rewardStatus(member.id)).place?.claims.find(c => c.cycle === 1)).toMatchObject({ steamPriceCents: 166, offerId: delivery.offerId });
  await expect(fulfillReward(owner, place!.number, { ...delivery, offerId: "900001112" })).rejects.toMatchObject({ code: "delivered" });
  await requestSkin(member, trade, 2);
  await expect(fulfillReward(owner, place!.number, delivery, 2)).rejects.toMatchObject({ code: "offer_used" });
  await fulfillReward(owner, place!.number, { ...delivery, offerId: "900001113" }, 2);
  expect(await db.nameRewardClaim.count({ where: { memberNumber: place!.number, deliveredAt: { not: null } } })).toBe(2);
  const tagMissing = await db.nameRewardMember.update({ where: { userId: member.id }, data: { nextCheckAt: new Date(0) } });
  vi.mocked(fetchSummaries).mockResolvedValueOnce([{ ...profile(member.steamId), personaName: "Without the tag" }]);
  await observeRewards();
  expect((await rewardStatus(member.id)).place).toMatchObject({ completedCycles: 2, progressMs: 0 });
  expect(await db.nameRewardClaim.count({ where: { memberNumber: tagMissing.number } })).toBe(2);
  await setEnrollment(owner, true);
  await enrollReward(newcomer);
});

it("checks every due member across Steam batches, including members above 100", async () => {
  const now = Date.now();
  await db.nameRewardMember.createMany({ data: steamIds.slice(3).map((id, n) => ({
    userId: prefix + (n + 3), accountKey: "synthetic-key-" + id,
    checkedAt: new Date(now - HOUR), nextCheckAt: new Date(now - 1), observation: "match",
  })) });
  vi.mocked(fetchSummaries).mockClear();
  // Previously enrolled members still qualify with the original shorter tag.
  vi.mocked(fetchSummaries).mockImplementation(async (ids) => ids.map(id => ({ ...profile(id), personaName: "Legacy | CS2Police" })));
  expect(await observeRewards()).toMatchObject({ checked: 101, earned: 0, unavailable: 0 });
  expect(vi.mocked(fetchSummaries).mock.calls.map(([ids]) => ids.length)).toEqual([100, 1]);
});

it("limits the Chrome credential to an active website session and rejects a tampered signature", async () => {
  const { rewardConnection, rewardViewer } = await import("@/lib/reward-connection");
  const session = await db.session.create({ data: { userId: member.id, tokenHash: "name-rewards-connection-test", expiresAt: new Date(Date.now() + HOUR) } });
  const token = rewardConnection(session.id);
  expect((await rewardViewer("Bearer " + token)).id).toBe(member.id);
  await expect(rewardViewer("Bearer " + token + "1")).rejects.toMatchObject({ status: 401 });
  await db.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  await expect(rewardViewer("Bearer " + token)).rejects.toMatchObject({ status: 401 });
});


it("resets a new member’s unfinished streak when only the shorter name is present", async () => {
  await db.nameRewardMember.update({ where: { userId: newcomer.id }, data: {
    progressMs: HOUR, checkedAt: new Date(Date.now() - HOUR), nextCheckAt: new Date(0),
  } });
  vi.mocked(fetchSummaries).mockResolvedValueOnce([{ ...profile(newcomer.steamId), personaName: "Player | CS2Police" }]);
  await observeRewards();
  expect((await rewardStatus(newcomer.id)).place).toMatchObject({ progressMs: 0, observation: "missing" });
});
