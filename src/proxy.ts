import { NextResponse, type NextRequest } from "next/server";
import { PREFIXED_LOCALES } from "@/i18n/config";

const CSP = [
  "default-src 'self'",
  // Next.js inlines small bootstrap scripts. The only third-party script origin is the owner's Google tag.
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatars.steamstatic.com https://avatars.akamai.steamstatic.com https://avatars.cloudflare.steamstatic.com https://avatars.fastly.steamstatic.com https://community.steamstatic.com https://community.cloudflare.steamstatic.com https://community.akamai.steamstatic.com https://cdn.steamstatic.com https://cdn.akamai.steamstatic.com https://steamcdn-a.akamaihd.net https://www.googletagmanager.com https://*.google-analytics.com https://*.clarity.ms https://c.bing.com",
  "font-src 'self'",
  "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.clarity.ms https://c.bing.com",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://steamcommunity.com",
  "manifest-src 'self'",
  "worker-src 'self'",
].join("; ");

// Localized pages (spec section 30): /{locale}/… is served by the internal /intl/{locale}/… route tree.
const LOCALE_PATH = new RegExp(`^/(${PREFIXED_LOCALES.join("|")})(/|$)`);

// /teams (Team Finder and private team workspaces) is never indexed. /tournaments is not listed: only a public, completed
// tournament may be indexed, and every other tournament page sends noindex in its own metadata.
const PRIVATE = /^\/(admin|dashboard|cases|checkout|lookup|signin|api|match-review|vault|c|share|unsubscribe|skins\/portfolio|teams)(\/|$)/;

type Redirects = Record<string, { to: string | null; status: number }>;
let cache: { at: number; map: Redirects } | null = null;

const MAINTENANCE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>CS2Police is briefly offline for maintenance</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B111B;color:#E6EDF7;font:16px/1.6 system-ui,sans-serif}main{max-width:32rem;padding:2rem}h1{font-size:1.6rem;margin:0 0 .5rem}p{color:#A3B3CC;margin:0}</style></head><body><main><h1>Back shortly</h1><p>CS2Police is offline for maintenance. Nothing is lost \u2014 please try again in a few minutes.</p></main></body></html>`;

async function redirects(origin: string): Promise<Redirects> {
  if (cache && Date.now() - cache.at < 60_000) return cache.map;
  try {
    const r = await fetch(`${origin}/api/internal/redirects`, { signal: AbortSignal.timeout(1500) });
    cache = { at: Date.now(), map: r.ok ? ((await r.json()) as Redirects) : cache?.map ?? {} };
  } catch {
    cache = { at: Date.now(), map: cache?.map ?? {} };
  }
  return cache.map;
}

export async function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const path = url.pathname;
  const canonical = (process.env.PUBLIC_ORIGIN ?? "").replace(/\/+$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";

  // Shortcut: a Steam-style profile path on any of our hosts opens the report flow for that player, so a user can
  // swap "steamcommunity.com" for our domain in a profile link. Strictly validated; never proxied to Steam.
  const steamPath = /^\/(?:profiles\/(\d{17})|id\/([A-Za-z0-9_-]{2,64}))\/?$/.exec(path);
  if (steamPath) {
    const target = steamPath[1] ?? `https://steamcommunity.com/id/${steamPath[2]}`;
    const res = NextResponse.redirect(`${canonical || url.origin}/report-now?id=${encodeURIComponent(target)}`, 302);
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // One canonical HTTPS host: www and the platform hostname 301 to it in a single hop.
  if (canonical.startsWith("https://")) {
    const want = new URL(canonical).host;
    // The shortcut hostname has no pages of its own: anything that is not a profile path explains the shortcut.
    const sc = (process.env.SHORTCUT_HOST ?? "").toLowerCase();
    if (sc && (host === sc || host === `www.${sc}`) && !path.startsWith("/api/health")) return NextResponse.redirect(`${canonical}/rp`, 301);
    // /api/v1 (developer API) is exempt: a cross-origin CORS preflight must never be answered with a redirect.
    if (host && host !== want && !path.startsWith("/api/health") && !path.startsWith("/api/ready") && !path.startsWith("/api/v1/")) {
      return NextResponse.redirect(`${canonical}${path.toLowerCase() === path ? path : path.toLowerCase()}${url.search}`, 301);
    }
  }

  if (!path.startsWith("/api/") && !path.startsWith("/_next/")) {
    // Consistent lowercase URLs and no trailing slash, resolved in one redirect.
    let clean = path;
    if (/[A-Z]/.test(clean) && !PRIVATE.test(clean)) clean = clean.toLowerCase();
    if (clean.length > 1 && clean.endsWith("/")) clean = clean.replace(/\/+$/, "");
    const base = canonical || url.origin;
    if (clean === "/report-simulation") return NextResponse.redirect(`${base}/report-now${url.search}`, 301);
    const map = await redirects(`http://127.0.0.1:${process.env.PORT ?? 3000}`);
    // Maintenance mode (owner switch): public pages answer 503 with Retry-After; sign-in and admin stay reachable.
    if (map["/__maintenance"] && !/^\/(admin|signin)(\/|$)/.test(clean)) {
      return new NextResponse(MAINTENANCE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "600", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
    }
    const hit = map[clean];
    if (hit) {
      if (hit.status === 410 || !hit.to) return new NextResponse("Gone", { status: 410, headers: { "X-Robots-Tag": "noindex" } });
      return NextResponse.redirect(`${base}${hit.to}`, 301);
    }
    if (clean !== path) return NextResponse.redirect(`${base}${clean}${url.search}`, 301);
  }

  // The internal route tree is never a public URL. There is deliberately no Accept-Language redirect: crawlers and
  // people get the page they asked for, and a language is only ever chosen with the switcher.
  if (/^\/intl(\/|$)/.test(path)) return NextResponse.redirect(`${canonical || url.origin}${path.slice(5) || "/"}${url.search}`, 301);
  const res = LOCALE_PATH.test(path) ? NextResponse.rewrite(new URL(`/intl${path}${url.search}`, req.url)) : NextResponse.next();
  const embed = path.startsWith("/embed/");
  // Pages that show a live preview of an embeddable tool may frame our own /embed/* documents, nothing else.
  const previews = /^\/(widgets|dashboard|admin\/widgets)(\/|$)/.test(path);
  const predictions = /^\/(?:[a-z]{2}\/)?cs2-predictions$/.test(path);
  const csp = predictions ? CSP.replace("frame-src 'none'", "frame-src https://guessfc.app/api/partner/v1/esports/embed/")
    .replace("img-src 'self'", "img-src 'self' https://cdn-api.pandascore.co") : previews ? CSP.replace("frame-src 'none'", "frame-src 'self'") : CSP;
  res.headers.set("Content-Security-Policy", embed ? csp + "; frame-ancestors *" : csp + "; frame-ancestors 'none'");
  if (!embed) res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (url.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https") res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  // Private areas: belt-and-braces noindex header in addition to meta robots; never cached by shared caches.
  if (PRIVATE.test(path)) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    // Public, deploy-versioned datasets keep their own cache headers too.
    if (!path.startsWith("/api/steam/") && path !== "/api/research/stickers") res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}

// The demo upload is excluded: with a proxy in front, Next.js buffers the whole request body in memory and cuts it at
// proxyClientMaxBodySize (10 MB). The route sets its own no-store / noindex headers and checks the Origin itself.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|brand/|sw.js|widget.js|manifest.webmanifest|api/me/demos/upload).*)"] };
