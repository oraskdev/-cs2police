import { expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { dailyArtEligible } from "@/lib/news-edition";
import { newsImage, newsLd, newsMeta } from "@/lib/news-media";
import { urlsetXml } from "@/lib/sitemap";
import { createDailyArtwork } from "@/lib/jobs/news-art";
import { GET } from "@/app/news-art/[slug]/route";
import archive from "@/generated/news-archive.json";

const mocks = vi.hoisted(() => ({
  article: vi.fn(), lookup: vi.fn(), save: vi.fn(), api: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: { contentItem: { findUnique: mocks.article }, newsImage: { findUnique: mocks.lookup, create: mocks.save } } }));
vi.mock("@/lib/usage", () => ({ providerFetch: mocks.api }));

const publishedAt = new Date("2026-12-12T09:00:00Z");
const n = { slug: "example-story", title: "News & more", description: "Analysis", publishedAt, createdAt: publishedAt, updatedAt: publishedAt, category: "analysis" };

it("includes every archived story with a separate large and small WebP", async () => {
  expect(archive.length).toBeGreaterThanOrEqual(126);
  expect(new Set(archive).size).toBe(archive.length);
  for (const slug of archive) {
    for (const thumb of [false, true]) {
      const path = newsImage(slug, thumb);
      expect(path).toMatch(/^\/news-images\//);
      expect(await sharp("public" + path).metadata()).toMatchObject({ format: "webp", width: thumb ? 480 : 1280, height: thumb ? 270 : 720 });
    }
  }
});

it("keeps the translation indexing policy and canonical URL", () => {
  const path = "/de/news/example-story";
  const meta = newsMeta({ robots: { index: false }, alternates: { canonical: path } }, n);
  const ld = newsLd(n, path, "de");
  expect(meta.robots).toEqual({ index: false });
  expect(meta.alternates?.canonical).toBe(path);
  expect(ld.author.name).toBe("CS2Police Team");
  expect(ld.inLanguage).toBe("de");
  expect(meta.openGraph?.images).toMatchObject([{ url: ld.image[0] }]);
  expect(ld.datePublished).toBe(publishedAt.toISOString());
});

it("retains older images but limits the Google News extension to 48 hours and 1000 stories", () => {
  const row = { loc: "https://example.org/news/a", image: "https://example.org/a.webp", news: { title: "A & B", published: publishedAt.toISOString() } };
  const xml = urlsetXml(Array(1002).fill(row), +publishedAt);
  expect(xml.match(/<news:news>/g)).toHaveLength(1000);
  expect(xml).toContain("A &amp; B");
  for (const now of [+publishedAt + 48 * 3600000, +publishedAt - 1]) {
    const old = urlsetXml([row], now);
    expect(old).toContain("<image:loc>");
    expect(old).not.toContain("<news:news>");
  }
});

it("only queues same-day plain daily editions starting December 12 UTC", () => {
  expect(dailyArtEligible("2026-12-11.json", new Date("2026-12-11T23:59Z"))).toBe(false);
  expect(dailyArtEligible("2026-12-12-series.json", publishedAt)).toBe(false);
  expect(dailyArtEligible("2026-12-13.json", publishedAt)).toBe(false);
  expect(dailyArtEligible("2026-12-12.json", publishedAt)).toBe(true);
  expect(dailyArtEligible("2026-12-12.json", new Date("2026-12-13T00:00Z"))).toBe(false);
});

it("never calls the provider for the archive, supplementary stories or completed jobs", async () => {
  vi.stubEnv("OPENAI_API_KEY", "mock");
  const clock = vi.spyOn(Date, "now").mockReturnValue(+publishedAt);
  try {
    await createDailyArtwork({ slug: archive[0] });
    expect(mocks.article).not.toHaveBeenCalled();
    const provenance = { edition: "2026-12-12-special.json", workflow: "source-checked edition" };
    mocks.article.mockResolvedValue({ ...n, status: "PUBLISHED", provenance });
    await createDailyArtwork(n);
    expect(mocks.api).not.toHaveBeenCalled();
    provenance.edition = "2026-12-12.json";
    const example = await readFile("public/news-images/fallback-news.webp");
    mocks.api.mockResolvedValue(Response.json({ data: [{ b64_json: example.toString("base64") }] }));
    await createDailyArtwork(n);
    const saved = mocks.save.mock.calls[0][0].data;
    expect(saved.slug).toBe(n.slug);
    expect(await sharp(saved.webp).metadata()).toMatchObject({ width: 1280, height: 720, format: "webp" });
    mocks.lookup.mockResolvedValue({ slug: n.slug });
    await createDailyArtwork(n);
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mocks.api.mock.calls[0][2].body)).toMatchObject({
      model: "gpt-image-2.6-flare", size: "1536x864", output_format: "webp", n: 1,
    });
  } finally {
    clock.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("serves a story chart and its thumbnail when generation fails, without scheduling new work", async () => {
  const slug = "after-singapore-quarterfinals-furia-the-one";
  const chart = await readFile("public/news-images/editorial/" + slug + ".webp");
  const event = await readFile("public/news-images/fallback-event.webp");
  const get = async (name: string, thumb = false) => {
    const req = new Request("https://example.org/news-art/" + name + ".webp" + (thumb ? "?thumb=1" : ""));
    return GET(req, { params: Promise.resolve({ slug: name + ".webp" }) });
  };
  const bytes = async (name: string, thumb = false) => Buffer.from(await (await get(name, thumb)).arrayBuffer());
  mocks.api.mockClear();
  mocks.article.mockResolvedValue({ status: "PUBLISHED", category: "tournament-news" });
  mocks.lookup.mockResolvedValue(null);
  expect((await bytes(slug)).equals(chart)).toBe(true);
  expect((await bytes(slug, true)).equals(await sharp(chart).resize(480, 270).webp({ quality: 81 }).toBuffer())).toBe(true);
  expect((await bytes("no-chart")).equals(event)).toBe(true);
  mocks.lookup.mockResolvedValue({ webp: event });
  expect((await bytes(slug)).equals(event)).toBe(true);
  mocks.article.mockResolvedValue({ status: "DRAFT" });
  expect((await get(slug)).status).toBe(404);
  expect(mocks.api).not.toHaveBeenCalled();
});
