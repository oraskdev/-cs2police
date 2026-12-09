import { buildSearchIndex } from "@/lib/search/sources";

export const revalidate = 600;

/**
 * Universal search index: one small JSON document (tools, pages, maps, callouts, guides, console commands, news),
 * regenerated at most every 10 minutes and cached by browsers and CDNs. Matching runs client-side.
 */
export async function GET() {
  const index = await buildSearchIndex();
  return new Response(JSON.stringify(index), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=600, stale-while-revalidate=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
