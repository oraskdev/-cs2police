import { beforeEach, expect, it, vi } from "vitest";
import { claimSupporterPerks } from "@/lib/supporter";
import { fetchSummaries } from "@/lib/steam/api";
import { db } from "@/lib/db";

vi.mock("@/lib/steam/api", () => ({ fetchSummaries: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { trainingResult: { findMany: vi.fn() } } }));
vi.mock("@/lib/ratelimit", () => ({ rateLimit: async () => ({ ok: true }) }));

const user = { id: "test-player", steamId: "76561198000037101" };
const now = new Date("2026-12-10T12:00:00Z");
const profile = (personaName: string, steamId = user.steamId) => ({
  steamId, personaName, profileUrl: "https://steamcommunity.com/", avatar: null, visibility: 3, timeCreated: null, countryCode: null,
});
beforeEach(() => vi.clearAllMocks());

it("releases the pack only for the signed-in Steam ID and the current tag", async () => {
  vi.mocked(fetchSummaries).mockResolvedValue([profile("Someone | CS2Police.com", "76561198000037102")]);
  await expect(claimSupporterPerks(user, now)).rejects.toMatchObject({ code: "steam_unavailable" });
  vi.mocked(fetchSummaries).mockResolvedValue([profile("Old name")]);
  await expect(claimSupporterPerks(user, now)).rejects.toMatchObject({ code: "tag_missing" });
  expect(db.trainingResult.findMany).not.toHaveBeenCalled();
});

it("scopes the log to the member and 30 UTC dates, and supplies the preset to a new player", async () => {
  vi.mocked(fetchSummaries).mockResolvedValue([profile("Alex | cs2police.com")]);
  vi.mocked(db.trainingResult.findMany).mockResolvedValue([]);
  const pack = await claimSupporterPerks(user, now);
  expect(pack).toMatchObject({ from: "2026-11-11", through: "2026-12-10", sessions: 0 });
  expect(db.trainingResult.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: user.id, createdAt: { gte: new Date("2026-11-11T00:00:00Z"), lte: now } } }));
  expect(pack.practiceConfig).toContain("mp_buy_anywhere 1");
  expect(pack.trainingCsv).toContain("played_at_utc,drill,score,duration_seconds");
});
