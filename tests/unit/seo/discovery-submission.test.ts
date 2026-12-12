import { expect, it, vi } from "vitest";
import type { Job } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  google: vi.fn(), provider: vi.fn(), logError: vi.fn(), upsert: vi.fn(), read: vi.fn(), items: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {
  setting: { findUnique: mocks.read, upsert: mocks.upsert },
  contentItem: { findMany: mocks.items },
  $transaction: mocks.transaction,
} }));
vi.mock("@/lib/admin/gsc", () => ({ submitSitemaps: mocks.google }));
vi.mock("@/lib/usage", () => ({ providerFetch: mocks.provider, logError: mocks.logError }));
vi.mock("@/lib/settings", () => ({ getSetting: async () => ({}), flag: async () => false }));
vi.mock("@/lib/faceit", () => ({ enabledModuleTools: async () => [] }));
import { handlers } from "@/lib/jobs/handlers";
import { LIVE_TOOLS } from "@/tools/registry";
import { toolPath } from "@/tools/path";
import { DISCOVERY_KEY } from "@/lib/tool-discovery";

it("sends all canonical public tools once, preserving pending changes after a rejection", async () => {
  vi.stubEnv("INDEXNOW_KEY", "example-index-key");
  const run = () => handlers["seo.indexnow"]({}, {} as Job);
  try {
    mocks.items.mockResolvedValue([{ type: "NEWS", slug: "example" }]);
    mocks.read.mockResolvedValue(null);
    mocks.provider.mockResolvedValueOnce(new Response("", { status: 429 }));
    await expect(run()).rejects.toThrow("IndexNow HTTP 429");
    expect(mocks.upsert).not.toHaveBeenCalled();
    mocks.provider.mockResolvedValueOnce(new Response("", { status: 202 }));
    await run();
    const body = JSON.parse(mocks.provider.mock.calls[1][2].body);
    const paths = body.urlList.map((url: string) => new URL(url).pathname);
    expect(paths).toEqual(expect.arrayContaining(["/", "/tools", "/news/example", ...LIVE_TOOLS.map((t) => toolPath(t.slug))]));
    expect(paths).not.toContain("/report-cs2-player");
    expect(new Set(paths).size).toBe(paths.length);
    expect(mocks.transaction).toHaveBeenCalledOnce();
    const settings = mocks.upsert.mock.calls.map(([arg]) => arg.create);
    expect(settings.some((s) => s.key === DISCOVERY_KEY)).toBe(true);
    mocks.read.mockImplementation(async ({ where }) => settings.find((s) => s.key === where.key));
    mocks.items.mockResolvedValue([]);
    await run();
    expect(mocks.provider).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllEnvs();
  }
});


it("keeps an explicit directory submission independent from the daily Google cooldown", async () => {
  mocks.google.mockResolvedValueOnce({ skipped: "submitted less than a day ago" })
    .mockResolvedValueOnce({ submitted: ["https://cs2police.com/sitemap.xml", "https://cs2police.com/sitemaps/pages.xml", "https://cs2police.com/sitemaps/tools.xml"], failed: [] });
  const submit = handlers["seo.gsc_sitemaps"];
  expect(await submit({}, {} as Job)).toHaveProperty("skipped");
  expect(await submit({ directory: true }, {} as Job)).toEqual({ submitted: 3, failed: 0 });
  expect(mocks.google.mock.calls).toEqual([["auto", false], ["manual", true]]);
});
