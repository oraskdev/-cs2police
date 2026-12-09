/**
 * Reads the site's own live sitemap the way a search engine does: /sitemap.xml, following sitemap indexes.
 * Only documents and URLs on our own host are followed or returned; the server never fetches a foreign URL.
 */

export type ParsedSitemap = { index: boolean; locs: string[] };

const decodeXml = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");

/** Pure: whether a sitemap document is an index, and the <loc> values it lists. */
export function parseSitemap(xml: string): ParsedSitemap {
  const index = /<sitemapindex[\s>]/i.test(xml);
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => decodeXml(m[1]));
  return { index, locs };
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Every page URL listed by `${origin}/sitemap.xml`, following nested indexes (depth ≤ 3, ≤ 60 documents).
 * Throws when the root sitemap cannot be read, so the caller can fall back to the generated list.
 */
export async function readLiveSitemap(origin: string, fetchFn: FetchLike = fetch, opts: { timeoutMs?: number; maxDocs?: number } = {}): Promise<string[]> {
  const host = new URL(origin).host;
  const own = (u: string) => { try { const x = new URL(u); return x.host === host && (x.protocol === "https:" || x.protocol === "http:"); } catch { return false; } };
  const maxDocs = opts.maxDocs ?? 60;
  const seenDocs = new Set<string>();
  const urls = new Set<string>();
  const queue: { url: string; depth: number }[] = [{ url: `${origin}/sitemap.xml`, depth: 0 }];
  let first = true;
  while (queue.length && seenDocs.size < maxDocs) {
    const { url, depth } = queue.shift()!;
    if (seenDocs.has(url)) continue;
    seenDocs.add(url);
    let xml: string;
    try {
      const res = await fetchFn(url, { redirect: "manual", headers: { "User-Agent": "CS2PoliceCoverage/1.0 (+https://cs2police.com)" }, signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000), cache: "no-store" });
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      xml = await res.text();
    } catch (e) {
      if (first) throw new Error(`Live sitemap unavailable: ${e instanceof Error ? e.message : "failed"}`);
      continue; // one broken child sitemap must not hide the rest
    }
    first = false;
    const p = parseSitemap(xml);
    for (const loc of p.locs) {
      if (!own(loc)) continue;
      if (p.index) { if (depth < 3) queue.push({ url: loc, depth: depth + 1 }); }
      else urls.add(loc);
    }
  }
  return [...urls];
}
