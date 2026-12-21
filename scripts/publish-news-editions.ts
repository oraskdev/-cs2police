import { scheduleReviews } from "../src/lib/jobs/news-review";
import { queueDailyTranslations } from "../src/lib/news-translations";
import { dailyArtEligible } from "../src/lib/news-edition";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { db } from "../src/lib/db";
import { wordCount } from "../src/lib/content";

const article = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(10).max(70),
  description: z.string().min(80).max(170),
  body: z.string().refine((body) => wordCount(body) >= 150, "Article is shorter than 150 words"),
  category: z.enum(["tournament-news", "patch-notes", "explainer", "analysis"]),
  sourceUrl: z.url({ protocol: /^https$/ }),
  sourceName: z.string().min(1),
  sourcePublishedAt: z.coerce.date(),
});

// Report only aggregate states for this edition. Never log prompts, keys or provider responses.
async function reportArtwork(slugs: string[]) {
  const jobs = await db.job.findMany({
    where: { type: "news.illustrate", idempotencyKey: { in: slugs.map((slug) => "news.illustrate:" + slug) } },
    select: { status: true, lastError: true },
  });
  const covers = await db.newsImage.count({ where: { slug: { in: slugs } } });
  const states: Record<string, number> = {};
  for (const job of jobs) {
    const code = job.lastError?.match(/^Artwork request failed, HTTP (\d{3})$/)?.[1];
    const state = code ? job.status + "_HTTP_" + code : job.status;
    states[state] = (states[state] ?? 0) + 1;
  }
  console.log("Daily news artwork", JSON.stringify({ stories: slugs.length, covers, states }));
}

async function main() {
  const directory = path.resolve("content/news");
  const slugs = new Set<string>();
  const titles = new Map<string, string>();
  for (const file of (await readdir(directory)).sort()) {
    if (!/^\d{4}-\d{2}-\d{2}(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?\.json$/.test(file)) continue;
    const raw = await readFile(path.join(directory, file), "utf8");
    const articles = z.array(article).min(1).parse(JSON.parse(raw));
    for (const item of articles) {
      if (slugs.has(item.slug)) throw new Error(`Duplicate news slug: ${item.slug}`);
      slugs.add(item.slug);
      if (process.argv.includes("--check")) {
        const key = item.title.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
        if (titles.has(key)) throw new Error(`Duplicate news title: ${titles.get(key)} and ${item.slug}`);
        titles.set(key, item.slug);
      }
    }
    if (process.argv.includes("--check")) continue;
    await db.$transaction(async (tx) => {
      // One claim per edition, including concurrent or repeated deployments. Later CMS edits stay authoritative.
      const claim = await tx.sourceItem.createMany({ skipDuplicates: true, data: [{
        feed: "editorial_editions", externalId: file, url: "/news", title: file,
        raw: "", hash: createHash("sha256").update(raw).digest("hex"), state: "PUBLISHED",
      }] });
      if (!claim.count) return;
      const publishedAt = new Date();
      await tx.contentItem.createMany({ data: articles.map((item) => ({
        ...item, type: "NEWS", locale: "en", status: "PUBLISHED", publishedAt,
        aiGenerated: true, provenance: { edition: file, workflow: "source-checked edition" },
      })) });
      if (dailyArtEligible(file, publishedAt)) {
        await tx.job.createMany({ skipDuplicates: true, data: articles.map(({ slug }, i) => ({
          type: "news.illustrate", payload: { slug }, idempotencyKey: "news.illustrate:" + slug,
          maxAttempts: 2, runAt: new Date(publishedAt.getTime() + i * 90000),
        })) });
      }
    });
    await queueDailyTranslations(file, articles).catch(() => console.warn("Daily translation scheduling failed", file));
    await scheduleReviews(file, articles).catch(() => console.warn("Editorial review scheduling failed", file));
    if (dailyArtEligible(file, new Date())) {
      await reportArtwork(articles.map((item) => item.slug)).catch(() => console.warn("Daily news artwork status unavailable"));
    }
  }
  console.log(`Validated ${slugs.size} editorial articles.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
