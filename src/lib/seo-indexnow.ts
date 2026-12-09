/**
 * IndexNow resubmission of sitemap URLs Google has not indexed (Bing, Yandex, Seznam, Naver and partners; Google does
 * not use IndexNow). The key is public by design and served at /indexnow-key.txt from INDEXNOW_KEY.
 *
 * Rules: production only (Render), at most once per URL per 7 days, in batches, every submission logged.
 */
import type { SeoUrlStatus } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { providerFetch } from "./usage";

const DAY = 86_400_000;
export const INDEXNOW_RESUBMIT_DAYS = 7;
export const INDEXNOW_BATCH = 100;
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

type Candidate = Pick<SeoUrlStatus, "url" | "path" | "inSitemap" | "verdict" | "noindex" | "httpStatus" | "robotsTxtState" | "indexNowAt">;

/** Pure: sitemap URLs Google reports as not indexed that IndexNow may receive now (7-day throttle per URL). */
export function pickIndexNow<T extends Candidate>(rows: T[], now: number, limit = 1000): T[] {
  return rows
    .filter((r) => r.inSitemap && r.verdict && r.verdict !== "PASS" && r.noindex !== true && (r.httpStatus === null || r.httpStatus === 200) && r.robotsTxtState !== "DISALLOWED")
    .filter((r) => !r.indexNowAt || now - r.indexNowAt.getTime() >= INDEXNOW_RESUBMIT_DAYS * DAY)
    .sort((a, b) => (a.indexNowAt?.getTime() ?? 0) - (b.indexNowAt?.getTime() ?? 0) || a.url.localeCompare(b.url))
    .slice(0, limit);
}

/** POSTs one batch to IndexNow. Throws on an HTTP error. */
export async function submitIndexNowBatch(urls: string[]): Promise<void> {
  const key = env.indexNowKey;
  if (!key) throw new Error("INDEXNOW_KEY is not set");
  const res = await providerFetch("indexnow", INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(env.origin).host, key, keyLocation: `${env.origin}/indexnow-key.txt`, urlList: urls }),
  }, { retries: 1 });
  // 200 OK and 202 Accepted are both success.
  if (res.status >= 400) throw new Error(`IndexNow HTTP ${res.status}`);
}

export type IndexNowResult = { skipped?: string; submitted: number; batches: number; urls: string[]; error?: string };

/**
 * Resubmits not-indexed sitemap URLs to IndexNow. Skips outside production and without a key. Marks each submitted
 * URL (indexNowAt) and writes one SeoCoverageLog entry per call that did anything.
 */
export async function resubmitNotIndexed(opts: { now?: Date; source?: string; submit?: (urls: string[]) => Promise<void> } = {}): Promise<IndexNowResult> {
  if (!env.onRender) return { skipped: "not production (IndexNow only runs on Render)", submitted: 0, batches: 0, urls: [] };
  if (!env.indexNowKey) return { skipped: "INDEXNOW_KEY is not set", submitted: 0, batches: 0, urls: [] };
  const now = opts.now ?? new Date();
  const submit = opts.submit ?? submitIndexNowBatch;
  const rows = await db.seoUrlStatus.findMany({ where: { inSitemap: true, verdict: { not: "PASS" } }, select: { url: true, path: true, inSitemap: true, verdict: true, noindex: true, httpStatus: true, robotsTxtState: true, indexNowAt: true } });
  const due = pickIndexNow(rows, now.getTime());
  const out: IndexNowResult = { submitted: 0, batches: 0, urls: [] };
  for (let i = 0; i < due.length; i += INDEXNOW_BATCH) {
    const batch = due.slice(i, i + INDEXNOW_BATCH).map((r) => r.url);
    try {
      await submit(batch);
    } catch (e) {
      out.error = e instanceof Error ? e.message.slice(0, 200) : "failed";
      break;
    }
    await db.seoUrlStatus.updateMany({ where: { url: { in: batch } }, data: { indexNowAt: now } });
    out.submitted += batch.length; out.batches++; out.urls.push(...batch);
  }
  if (out.submitted || out.error) {
    const paths = due.slice(0, out.submitted || 10).map((r) => r.path);
    await db.seoCoverageLog.create({
      data: {
        kind: "indexnow", ok: !out.error, count: out.submitted, at: now,
        detail: `${out.error ? `IndexNow failed after ${out.submitted} URL(s): ${out.error}` : `Sent ${out.submitted} not-indexed URL(s) to IndexNow in ${out.batches} batch(es)`}${opts.source ? ` (${opts.source})` : ""}: ${paths.slice(0, 15).join(", ")}${paths.length > 15 ? " …" : ""}`.slice(0, 1000),
      },
    });
  }
  return out;
}
