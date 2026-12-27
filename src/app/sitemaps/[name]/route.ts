import { sitemapResponse } from "@/lib/sitemap-response";
import { isSitemapName, sitemapUrls, urlsetXml } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const raw = (await ctx.params).name;
  const name = raw.replace(/\.xml$/, "");
  if (!raw.endsWith(".xml") || !isSitemapName(name)) return new Response("Not found", { status: 404 });
  return sitemapResponse(name, async () => urlsetXml(await sitemapUrls(name)));
}
