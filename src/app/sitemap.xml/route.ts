import { env } from "@/lib/env";
import { sitemapChildren, sitemapUrls } from "@/lib/sitemap";

export const revalidate = 600;

/** Sitemap index. Child maps are split by section (each stays far below the 50k URL / 50 MB limits). */
export async function GET() {
  const parts = await Promise.all((await sitemapChildren()).map(async (n) => ({ n, urls: await sitemapUrls(n) })));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts
    .map(({ n, urls }) => {
      const last = urls.map((u) => u.lastmod).filter(Boolean).sort().pop();
      return `  <sitemap><loc>${env.origin}/sitemaps/${n}.xml</loc>${last ? `<lastmod>${last}</lastmod>` : ""}</sitemap>`;
    })
    .join("\n")}\n</sitemapindex>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
