import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/internal/inventory-snapshot/route";
import { parseImport, savePublicInventory } from "@/lib/inventory";
import { COMMUNITY_FULL } from "../fixtures/inventory";

vi.mock("@/lib/inventory", async (original) => ({ ...await original<typeof import("@/lib/inventory")>(), savePublicInventory: vi.fn() }));
vi.mock("@/lib/settings", () => ({ flag: async () => true }));
vi.mock("@/lib/prices", async (original) => ({ ...await original<typeof import("@/lib/prices")>(), priceStatus: async () => ({ asOf: new Date() }) }));
const key = "test-only-public-inventory-credential";
const steamId = "76561198000096981";
function submit(header: string, raw: string, checkedAt = new Date()) {
  vi.stubEnv("INVENTORY_SNAPSHOT_KEY", key);
  const req = new NextRequest("https://example.test/api/internal/inventory-snapshot", { method: "POST",
    headers: { authorization: `Bearer ${header}`, "content-length": String(Buffer.byteLength(raw)), "x-steamid": steamId, "x-checked-at": checkedAt.toISOString() }, body: raw });
  return POST(req, { params: Promise.resolve({}) });
}
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it("rejects untrusted uploads and expired operator reads", async () => {
  const raw = JSON.stringify(COMMUNITY_FULL);
  expect((await submit("incorrect", raw)).status).toBe(404);
  expect((await submit(key, raw, new Date(0))).status).toBe(400);
  expect(savePublicInventory).not.toHaveBeenCalled();
});
it("marks visible assets below Steam's reported total as partial", async () => {
  const raw = JSON.stringify({ ...COMMUNITY_FULL, total_inventory_count: 391 });
  expect(parseImport(raw)).toMatchObject({ ok: true, more: true });
  vi.mocked(savePublicInventory).mockResolvedValue({
    ok: true, steamId, itemCount: 6, pricedCount: 4, totalUsdCents: 500, unpricedCount: 2, nonMarketableCount: 0,
    topItems: [], items: [], byType: [], truncated: true, source: "community", fromCache: false, pricesStale: false,
    fetchedAt: new Date().toISOString(), priceAsOf: new Date().toISOString(),
  });
  expect((await submit(key, raw)).status).toBe(200);
  expect(savePublicInventory).toHaveBeenCalledWith(steamId, expect.objectContaining({ source: "community", truncated: true }), expect.any(Date), expect.any(Date));
});
