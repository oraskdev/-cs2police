import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { ConnectedInventory } from "@/components/account/ConnectedInventory";
import { valueInventory } from "@/lib/inventory";
import { flag } from "@/lib/settings";

vi.mock("@/lib/inventory", () => ({ valueInventory: vi.fn() }));
vi.mock("@/lib/settings", () => ({ flag: vi.fn() }));

const steamId = "76561198000090011";
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(flag).mockResolvedValue(true);
});

it("values the linked SteamID and identifies a partial estimate", async () => {
  vi.mocked(valueInventory).mockResolvedValue({
    ok: true, steamId, totalUsdCents: 609, itemCount: 5, pricedCount: 3, nonMarketableCount: 2,
    unpricedCount: 0, topItems: [], byType: [], items: [], truncated: true,
    fetchedAt: "2026-12-11T12:00:00Z", priceAsOf: "2026-12-11T11:00:00Z",
    source: "community", fromCache: true, pricesStale: false,
  });
  const html = renderToStaticMarkup(await ConnectedInventory({ steamId }));
  expect(valueInventory).toHaveBeenCalledWith(steamId);
  for (const text of ["$6.09", "3 of 5", "partial inventory", "12:00", "11:00", steamId]) expect(html).toContain(text);
});

it("explains an inaccessible inventory without assigning it a dollar value", async () => {
  vi.mocked(valueInventory).mockResolvedValue({ ok: false, state: "private", steamId, message: "Private inventory" });
  const html = renderToStaticMarkup(await ConnectedInventory({ steamId }));
  expect(html).toContain("Steam privacy settings");
  expect(html).not.toContain("$0");
});

it("skips unlinked accounts and respects the inventory feature switch", async () => {
  expect(await ConnectedInventory({ steamId: "local-user" })).toBeNull();
  vi.mocked(flag).mockResolvedValue(false);
  expect(await ConnectedInventory({ steamId })).toBeNull();
  expect(valueInventory).not.toHaveBeenCalled();
});
