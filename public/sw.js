/* CS2Police service worker: makes the site installable and gives an offline fallback.
   It never caches private pages, account pages or API responses. Public reference pages you
   opened (tools, commands, maps, guides) are kept for offline reading, at most 40 of them. */
const CACHE = "cs2p-static-v2";
const PAGES = "cs2p-pages-v1";
const PRIVATE = /^\/(admin|dashboard|cases|checkout|lookup|signin|api|match-review|vault|c|favorites|search)(\/|$)/;
const OFFLINE_OK = /^\/(tools(\/[a-z0-9-]+)?|commands(\/[a-z0-9-]+)?|maps(\/[a-z0-9-]+)?|guides(\/[a-z0-9-]+)?|cs2-[a-z0-9-]+|training)$/;
const MAX_PAGES = 40;
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/offline.html", "/brand/mark.svg"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
async function remember(req, res) {
  const c = await caches.open(PAGES);
  await c.put(req, res);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await c.delete(k);
}
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || PRIVATE.test(url.pathname)) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
    return;
  }
  if (req.mode !== "navigate") return;
  const cacheable = !url.search && OFFLINE_OK.test(url.pathname);
  e.respondWith(fetch(req).then((res) => {
    const cc = res.headers.get("cache-control") || "";
    if (cacheable && res.ok && res.type === "basic" && !/no-store|private/.test(cc)) { const copy = res.clone(); e.waitUntil(remember(new Request(url.pathname), copy)); }
    return res;
  }).catch(async () => (cacheable && (await caches.match(new Request(url.pathname), { cacheName: PAGES }))) || caches.match("/offline.html")));
});
