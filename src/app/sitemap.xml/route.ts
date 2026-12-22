import { env } from "@/lib/env";
import { sitemapChildren, sitemapUrls } from "@/lib/sitemap";

// Resolve the current catalogue at request time. A build should never pin a partial database snapshot.
export const dynamic = "force-dynamic";
let cached: { xml: string; expires: number } | undefined;

/** Sitemap index. Child maps are split by section (each stays far below the 50k URL / 50 MB limits). */
export async function GET() {
  const headers = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=60" };
  if (cached && cached.expires > Date.now()) return new Response(cached.xml, { headers });
  const parts = [];
  for (const n of await sitemapChildren()) {
    const urls = await sitemapUrls(n);
    if (!urls.length) continue;
    parts.push({ n, last: urls.map((u) => u.lastmod).filter(Boolean).sort().pop() });
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts
    .map(({ n, last }) => {
      return `  <sitemap><loc>${env.origin}/sitemaps/${n}.xml</loc>${last ? `<lastmod>${last}</lastmod>` : ""}</sitemap>`;
    })
    .join("\n")}\n</sitemapindex>\n`;
  cached = { xml, expires: Date.now() + 60000 };
  return new Response(xml, { headers });
}
