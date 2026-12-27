/** Cache only public XML. A failed refresh can reuse a recent complete response
 * on this instance. Never publish an empty replacement during a database outage. */
const snapshots = new Map<string, { xml: string; at: number }>();
const refreshing = new Map<string, Promise<string>>();
const headers = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=60" };

export async function sitemapResponse(key: string, build: () => Promise<string>) {
  const last = snapshots.get(key);
  if (last && Date.now() - last.at < 60_000) return new Response(last.xml, { headers });
  let pending = refreshing.get(key);
  if (!pending) {
    pending = build().then(xml => {
      // Empty optional sections are valid, but the index omits them. Do not retain retired maps.
      snapshots.delete(key);
      if (xml.includes("<loc>") && xml.length <= 2_000_000) {
        if (snapshots.size >= 24) snapshots.delete(snapshots.keys().next().value!);
        snapshots.set(key, { xml, at: Date.now() });
      }
      return xml;
    }).finally(() => refreshing.delete(key));
    refreshing.set(key, pending);
  }
  try {
    return new Response(await pending, { headers });
  } catch {
    const usable = last && Date.now() - last.at < 3_600_000;
    console.warn("Sitemap refresh failed", JSON.stringify({ key, fallback: !!usable }));
    if (usable) return new Response(last.xml, { headers: { ...headers, "Cache-Control": "no-store", "X-Sitemap-Cache": "stale" } });
    return new Response("Sitemap temporarily unavailable", { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }
}
