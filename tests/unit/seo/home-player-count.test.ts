import { beforeEach, expect, it, vi } from "vitest";

const { findFirst, fetchCount } = vi.hoisted(() => ({ findFirst: vi.fn(), fetchCount: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { metricSnapshot: { findFirst } } }));
vi.mock("@/lib/steam/api", () => ({ fetchCs2PlayerCount: fetchCount, fetchCs2ServerStatus: vi.fn() }));
import { homePlayerCount } from "@/lib/metrics";

beforeEach(() => vi.clearAllMocks());

it("keeps a cold homepage static without triggering a no-store request", async () => {
  findFirst.mockResolvedValue(null);
  expect(await homePlayerCount()).toBeNull();
  expect(fetchCount).not.toHaveBeenCalled();
});

it("shows only a recent valid count with its actual sample time", async () => {
  const ts = new Date();
  findFirst.mockResolvedValue({ value: 412345, ts });
  expect(await homePlayerCount()).toEqual({ value: 412345, ts: ts.toISOString() });
  const query = findFirst.mock.calls[0][0];
  expect(query.where.key).toBe("cs2.players");
  expect(query.where.ts.gte.getTime()).toBeGreaterThanOrEqual(ts.getTime() - 900_000);
  expect(query.orderBy).toEqual({ ts: "desc" });
  findFirst.mockResolvedValue({ value: -1, ts });
  expect(await homePlayerCount()).toBeNull();
  expect(fetchCount).not.toHaveBeenCalled();
});
