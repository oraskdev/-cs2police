import { sitemapResponse } from "@/lib/sitemap-response";
import { env } from "@/lib/env";
import { sitemapChildren, sitemapUrls } from "@/lib/sitemap";

// Resolve the current catalogue at request time. A build should never pin a partial database snapshot.
export const dynamic = "force-dynamic";

/** Sitemap index. Child maps are split by section (each stays far below the 50k URL / 50 MB limits). */
export async function GET() {
  return sitemapResponse("index", buildIndex);
}

async function buildIndex() {
  const parts = [];
  for (const n of await sitemapChildren()) {
    const urls = await sitemapUrls(n);
    if (!urls.length) continue;
    parts.push({ n, last: urls.map((u) => u.lastmod).filter(Boolean).sort().pop() });
  }
  if (!parts.length) throw new Error("Missing sitemap sections");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts
    .map(({ n, last }) => {
      return `  <sitemap><loc>${env.origin}/sitemaps/${n}.xml</loc>${last ? `<lastmod>${last}</lastmod>` : ""}</sitemap>`;
    })
    .join("\n")}\n</sitemapindex>\n`;
}
