/* CS2Police service worker: makes the site installable and gives an offline fallback.
   It never caches private pages, account pages or API responses. Public pages you opened
   that the server marks as shared-cacheable (tools, commands, maps, guides) are kept for offline reading, at most 40.
   Updates: a new version waits until the page asks it to take over (the "new version available" prompt posts
   SKIP_WAITING); cache names carry the version so the old caches are deleted on activation.
   Push: shows Web Push notifications sent by the server and opens their same-site link on click. */
const VERSION = "v3";
const CACHE = "cs2p-static-" + VERSION;
const PAGES = "cs2p-pages-" + VERSION;
const PRIVATE = /^\/(admin|dashboard|cases|checkout|lookup|signin|api|match-review|vault|c|favorites|search|share|unsubscribe|skins\/portfolio|teams|tournaments)(\/|$)/;
const OFFLINE_OK = /^\/[a-z0-9-]*(\/[a-z0-9-]+)?$/;
const MAX_PAGES = 40;
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/offline.html", "/brand/mark.svg"]))); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", (e) => {
  const d = e.data;
  if (d && d.type === "SKIP_WAITING") self.skipWaiting();
  else if (d && d.type === "GET_VERSION" && e.ports && e.ports[0]) e.ports[0].postMessage({ type: "VERSION", version: VERSION });
});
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
    if (cacheable && res.ok && res.type === "basic" && /s-maxage|public/.test(cc) && !/no-store|private/.test(cc)) { const copy = res.clone(); e.waitUntil(remember(new Request(url.pathname), copy)); }
    return res;
  }).catch(async () => (cacheable && (await caches.match(new Request(url.pathname), { cacheName: PAGES }))) || caches.match("/offline.html")));
});
/* Only a same-site path is ever opened from a notification. */
function safePath(u) { return typeof u === "string" && /^\/(?!\/)[A-Za-z0-9/_\-.?=&%]*$/.test(u) ? u : "/dashboard?tab=notifications"; }
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  const title = typeof d.title === "string" && d.title ? d.title.slice(0, 80) : "CS2Police";
  const opts = { body: typeof d.body === "string" ? d.body.slice(0, 240) : "", icon: "/brand/icon-192.png", badge: "/brand/icon-192.png", data: { url: safePath(d.url) } };
  if (typeof d.tag === "string" && d.tag) opts.tag = d.tag.slice(0, 64);
  e.waitUntil(self.registration.showNotification(title, opts));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(safePath(e.notification.data && e.notification.data.url), location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url === target && "focus" in c) return c.focus();
    return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
  }));
});
