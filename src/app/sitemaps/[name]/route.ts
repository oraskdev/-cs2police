import { SITEMAP_NAMES, sitemapUrls, urlsetXml, type SitemapName } from "@/lib/sitemap";

export const revalidate = 600;

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const raw = (await ctx.params).name;
  const name = raw.replace(/\.xml$/, "") as SitemapName;
  if (!raw.endsWith(".xml") || !SITEMAP_NAMES.includes(name)) return new Response("Not found", { status: 404 });
  return new Response(urlsetXml(await sitemapUrls(name)), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
