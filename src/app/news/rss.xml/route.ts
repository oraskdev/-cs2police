import { NEWS_AUTHOR, newsImage } from "@/lib/news-media";
import { env } from "@/lib/env";
import { publishedNews } from "@/lib/content";

// Editions are inserted at startup, after the build. Generate the feed from the live database.
export const dynamic = "force-dynamic";

export async function GET() {
  const items = await publishedNews(30);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n<title>CS2Police news</title>\n<link>${env.origin}/news</link>\n<atom:link href="${env.origin}/news/rss.xml" rel="self" type="application/rss+xml"/>\n<description>Counter-Strike 2 updates summarised from official sources.</description>\n<language>en</language>\n${items
    .map((n) => `<item><title>${esc(n.title)}</title><link>${env.origin}/news/${n.slug}?utm_source=rss&amp;utm_medium=feed</link><guid isPermaLink="false">${n.id}</guid><pubDate>${(n.publishedAt ?? n.createdAt).toUTCString()}</pubDate><dc:creator>${NEWS_AUTHOR}</dc:creator><media:content url="${esc(env.origin + newsImage(n.slug))}" type="image/webp" medium="image" width="1280" height="720"/><description>${esc(n.description)}</description></item>`)
    .join("\n")}\n</channel></rss>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=60" } });
}
