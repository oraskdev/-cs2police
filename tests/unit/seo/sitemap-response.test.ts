import { expect, it, vi } from "vitest";
import { sitemapResponse } from "@/lib/sitemap-response";

it("shares refresh work and serves the last complete sitemap only within the fallback window", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(0);
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const xml = "<urlset><url><loc>https://cs2police.com/</loc></url></urlset>";
    const make = vi.fn().mockResolvedValue(xml);
    const read = () => sitemapResponse("test", make);
    const [a,b] = await Promise.all([read(), read()]);
    expect(await a.text()).toBe(xml);
    expect(await b.text()).toBe(xml);
    expect(make).toHaveBeenCalledTimes(1);
    make.mockRejectedValue(new Error("offline"));
    clock.mockReturnValue(61_000);
    const stale = await read();
    expect(stale.headers.get("X-Sitemap-Cache")).toBe("stale");
    expect(await stale.text()).toBe(xml);
    clock.mockReturnValue(3_600_000);
    const retry = await read();
    expect(retry.status).toBe(503);
    expect(retry.headers.get("Retry-After")).toBe("60");
    make.mockResolvedValue(xml);
    expect((await read()).status).toBe(200);
  } finally { warning.mockRestore(); clock.mockRestore(); }
});
