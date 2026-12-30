import { expect, it, vi } from "vitest";
import type { Job } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  jobs: vi.fn(), updated: vi.fn(), google: vi.fn(), provider: vi.fn(), logError: vi.fn(), upsert: vi.fn(), read: vi.fn(), items: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {
  setting: { findUnique: mocks.read, upsert: mocks.upsert },
  contentItem: { findMany: mocks.items },
  esportsTournament: { findMany: async () => [] },
  esportsTeam: { findMany: async () => [] },
  esportsMatch: { findMany: async () => [] },
  giveaway: { findFirst: async () => null },
  seoUrlStatus: { updateMany: vi.fn(), findMany: async () => [] },
  job: { create: mocks.jobs, update: mocks.updated },
  jobSchedule: { findMany: async () => ["seo.indexnow","seo.gsc_sitemaps","seo.audit"].map(type => ({ type })) },
  $transaction: mocks.transaction,
} }));
vi.mock("@/lib/sitemap", async (load) => ({
  ...await load<typeof import("@/lib/sitemap")>(), sitemapChildren: async () => ["pages","guides","news","tools"],
}));
vi.mock("@/lib/skins/catalog", () => ({ indexableCatalog: async () => ({ skin: [], sticker: [] }) }));
vi.mock("@/lib/inventory", () => ({ indexableBoardPaths: async () => [] }));
vi.mock("@/lib/feedback", () => ({ lastRoadmapUpdate: async () => null }));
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
    const now = new Date();
    const article = { type: "NEWS", slug: "example", createdAt: now, publishedAt: now, updatedAt: now };
    mocks.items.mockResolvedValue([article]);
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

    await run();
    expect(mocks.provider).toHaveBeenCalledTimes(2);
    mocks.items.mockResolvedValue([{ ...article, updatedAt: new Date(now.getTime() + 1000) }]);
    mocks.provider.mockResolvedValueOnce(new Response("", { status: 200 }));
    await run();
    expect(JSON.parse(mocks.provider.mock.calls[2][2].body).urlList.sort()).toEqual([
      "http://localhost:3000/", "http://localhost:3000/news", "http://localhost:3000/news/example",
    ]);
    expect(mocks.jobs).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      type: "seo.gsc_sitemaps", payload: { sections: ["pages","news"] },
    }) }));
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
  expect(mocks.google.mock.calls).toEqual([["auto", false, []], ["manual", true, []]]);
});

it("remembers accepted maps on partial failure and retries only pending Google submissions", async () => {
  mocks.google.mockResolvedValueOnce({ submitted: ["https://cs2police.com/sitemap.xml"], failed: [{ path: "https://cs2police.com/sitemaps/guides.xml", error: "HTTP 503" }] });
  await expect(handlers["seo.gsc_sitemaps"]({ sections: ["guides", "../private"] }, { id: "job" } as Job)).rejects.toThrow("503");
  expect(mocks.updated).toHaveBeenCalledWith({ where: { id: "job" }, data: { payload: { sections: ["guides"], completed: ["/sitemap.xml"] } } });
});
