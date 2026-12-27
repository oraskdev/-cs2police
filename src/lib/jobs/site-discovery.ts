import type { Job } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { providerFetch } from "../usage";
import { DISCOVERY_KEY, toolDiscovery } from "../tool-discovery";
import { sitemapChildren, sitemapSection } from "../sitemap";
import { revisionKey, type Revisions } from "../page-revisions";
import { enqueue } from "./queue";

const INDEXNOW_LIMIT = 10000;
const LAST = "seo.indexnow.last";

/** Scan the canonical sitemap inventory after a rollout and hourly for changes published without a deploy.
 * The first run adopts existing dates, including the previous tools checkpoint, without pinging the whole archive. */
export async function discoverSite(job: Job) {
  const key = env.indexNowKey;
  const now = new Date();
  const tools = await toolDiscovery();
  const last = (await db.setting.findUnique({ where: { key: LAST } }))?.value as { at: string; sections?: string[] } | undefined;
  const names = await sitemapChildren();
  const retired = last?.sections?.filter((n) => !names.includes(n)) ?? [];
  const updates = new Map<string, Revisions>();
  const sections = new Set<string>();
  const changed = new Set<string>();
  const paths = new Set<string>();
  const since = last?.at ?? new Date(now.getTime() - 86400000).toISOString();
  for (const name of names) {
    const section = await sitemapSection(name, tools, now.toISOString().slice(0,10));
    if (section.initial || section.changed.length || section.removed) updates.set(name, section.state);
    if (section.changed.length || section.removed) sections.add(name);
    for (const path of section.changed) changed.add(path);
    for (const u of section.urls) {
      const path = u.loc.slice(env.origin.length);
      if (paths.has(path)) throw new Error("Duplicate canonical URL in " + name);
      paths.add(path);
      // The homepage FAQ changed with the first rollout. Keep any news published during migration.
      if (section.initial && (last?.sections || path === "/" || path.startsWith("/esports/schedule/") || tools.changed.includes(path)
        || (name === "news" && u.news && u.news.published > since))) {
        sections.add(name);
        changed.add(path);
      }
    }
  }
  const urls = [...changed].map((p) => env.origin + p);
  const switches = await db.jobSchedule.findMany({ where: { enabled: true, type: { in: ["seo.daily_search", "seo.gsc_sitemaps", "seo.audit", "seo.indexnow", "seo.inspect"] } }, select: { type: true } });
  const enabled = new Set(switches.map((s) => s.type));
  const group = "discovery:" + job.id;
  // Queue Google independently of Bing availability. The same scan retry cannot enqueue a second copy.
  if ((sections.size || retired.length) && enabled.has("seo.gsc_sitemaps")) {
    await enqueue("seo.gsc_sitemaps", { sections: [...sections] }, { idempotencyKey: group + ":google" });
  }
  let sent = 0;
  if (key && enabled.has("seo.indexnow")) {
    for (let offset = 0; offset < urls.length; offset += INDEXNOW_LIMIT) {
      const urlList = urls.slice(offset, offset + INDEXNOW_LIMIT);
      const res = await providerFetch("indexnow", "https://api.indexnow.org/indexnow", {
        method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host: new URL(env.origin).host, key, keyLocation: env.origin + "/indexnow-key.txt", urlList }),
      }, { retries: 1 });
      console.info("Search discovery IndexNow", JSON.stringify({ status: res.status, total: urlList.length }));
      if (!res.ok) throw new Error("IndexNow HTTP " + res.status);
      sent += urlList.length;
    }
  }
  const summary = { checked: paths.size, maps: names.length, submitted: sent, changed: urls.length, sections: [...sections], retired };
  const checkpoint = { at: now.toISOString(), submitted: sent, sections: names };
  const writes = [
    ...[...updates].map(([name,value]) => ({ key: revisionKey(name), value })),
    { key: LAST, value: checkpoint },
    { key: DISCOVERY_KEY, value: tools.snapshot },
  ];
  // Advance only after acceptance. Mark previously inspected URLs for a fresh inspection and live audit.
  await db.$transaction([
    ...writes.map(({key,value}) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })),
    ...(retired.length ? [db.setting.deleteMany({ where: { key: { in: retired.map(revisionKey) } } })] : []),
    ...(urls.length ? [db.seoUrlStatus.updateMany({ where: { url: { in: urls } },
      data: { inspectedAt: null, auditedAt: null, ...(sent ? { indexNowAt: now } : {}) } })] : []),
  ]);
  if (enabled.has("seo.audit") && (urls.length || job.idempotencyKey?.startsWith("discovery:"))) {
    await enqueue("seo.audit", { changed: urls.slice(0,60), release: true }, { idempotencyKey: group + ":audit" });
  }
  // Refresh once on rollout when migrating from a digest without matched segments.
  if (enabled.has("seo.daily_search") && job.idempotencyKey?.startsWith("discovery:")) {
    const { latestDailySearch } = await import("../admin/daily-search");
    if (!(await latestDailySearch())?.breakdown) {
      await enqueue("seo.daily_search", {}, { idempotencyKey: "search-segments:v1:" + now.toISOString().slice(0,10) });
    }
  }
  if (enabled.has("seo.inspect") && job.idempotencyKey?.startsWith("discovery:")) {
    await enqueue("seo.inspect", { release: true }, { idempotencyKey: group + ":inspect" });
  }
  if (enabled.has("seo.inspect")) {
    // One immediate sample per changed language. Give Google time to crawl before
    // checking the entire batch in small groups alongside the normal rotation.
    const news = urls.filter(url => /^\/[a-z]{2}\/news\/[a-z0-9-]+$/.test(new URL(url).pathname));
    const sample = [...new Map(news.map(url => [new URL(url).pathname.split("/")[1], url])).values()];
    if (sample.length) {
      await enqueue("seo.inspect", { news: sample, phase: "initial" }, { idempotencyKey: group + ":news" });
      for (let i = 0; i < Math.min(news.length, 450); i += 25) {
        await enqueue("seo.inspect", { news: news.slice(i, i + 25), phase: "follow-up" }, {
          idempotencyKey: group + ":news:" + i, runAt: new Date(now.getTime() + 48 * 3600000 + i * 2400),
        });
      }
    }
  }
  console.info("Search discovery scan", JSON.stringify(summary));
  return summary;
}
