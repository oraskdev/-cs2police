import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/inventory/screenshot/route";
vi.mock("@/lib/settings", () => ({ flag: async () => true }));
vi.mock("@/lib/ratelimit", () => ({ rateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/crypto", () => ({ ipHash: () => "visitor" }));
const inspect = "steam://run/730//+csgo_econ_action_preview%20" + "a1".repeat(75);
const call = (link: string) => POST(new NextRequest("https://cs2police.com/api/inventory/screenshot", {
  method: "POST", headers: { origin: "https://cs2police.com", "content-type": "application/json" }, body: JSON.stringify({ inspect: link }),
}), { params: Promise.resolve({}) });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });
it("refuses a web address as an inspect link", async () => {
  vi.stubEnv("PUBLIC_ORIGIN", "https://cs2police.com");
  const upstream = vi.fn(); vi.stubGlobal("fetch", upstream);
  expect((await call("https://example.com/image")).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});
it("respects the pending delay and retrieves the same render", async () => {
  vi.stubEnv("PUBLIC_ORIGIN", "https://cs2police.com"); vi.stubEnv("STEAMWEBAPI_KEY", "example");
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-11T08:30:00Z"));
  const upstream = vi.fn().mockResolvedValueOnce(Response.json({ job_id: "job-1" }, { status: 202, headers: { "Retry-After": "11" } }))
    .mockResolvedValueOnce(new Response("image", { headers: { "Content-Type": "image/avif" } }));
  vi.stubGlobal("fetch", upstream);
  expect((await call(inspect)).status).toBe(202);
  expect((await call(inspect)).headers.get("retry-after")).toBe("11");
  expect(upstream).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(12000);
  const response = await call(inspect);
  expect(response.headers.get("content-type")).toBe("image/avif");
  const url = new URL(upstream.mock.calls[1][0]);
  expect(url.searchParams.get("job_id")).toBe("job-1");
  expect(url.searchParams.has("url")).toBe(false);
});
