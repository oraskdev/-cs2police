/**
 * Pure helpers shared by the server, the dashboard and the public /widgets page. No database, no Node APIs.
 * Snippets always point at the production site, wherever the page showing them is rendered.
 */
export const WIDGET_SITE = "https://cs2police.com";
export const WIDGET_ID_RE = /^W-[A-HJ-NP-Z2-9]{10}$/;
export const TOOL_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,8}$/;
export const WIDGET_MAX_PER_USER = 20;
export const WIDGET_REF_HOSTS_PER_DAY = 50;
export const WIDGET_OTHER_HOST = "other";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Path of the embed page for a tool, optionally tied to a tracked widget. */
export function embedPath(slug: string, publicId?: string | null): string {
  return `/embed/${slug}${publicId ? `?w=${encodeURIComponent(publicId)}` : ""}`;
}

/** Plain iframe snippet. Works on its own, with or without a widget id. */
export function iframeSnippet(o: { slug: string; name: string; height: number; publicId?: string | null; site?: string }): string {
  return `<iframe src="${o.site ?? WIDGET_SITE}${embedPath(o.slug, o.publicId)}" title="${esc(o.name)} by CS2Police" width="100%" height="${o.height}" loading="lazy" allow="clipboard-write" style="border:0;max-width:100%"></iframe>`;
}

/** Auto-resizing snippet: a placeholder div plus the small loader script. */
export function scriptSnippet(o: { slug: string; publicId?: string | null; site?: string }): string {
  return `<div data-cs2police-widget="${o.publicId ?? ""}" data-tool="${o.slug}"></div>\n<script async src="${o.site ?? WIDGET_SITE}/widget.js"></script>`;
}

/**
 * Canonical tool page with attribution parameters. A tracked widget is credited to its own id
 * (utm_source=widget); a plain embed without an id keeps the parameters it has always had (utm_source=embed).
 */
export function attributionUrl(slug: string, publicId?: string | null, site: string = WIDGET_SITE): string {
  return publicId
    ? `${site}/${slug}?utm_source=widget&utm_medium=embed&utm_campaign=${encodeURIComponent(publicId)}`
    : `${site}/${slug}?utm_source=embed&utm_medium=embed&utm_campaign=${encodeURIComponent(slug)}`;
}

/**
 * Normalises what a site owner types as "my domain" into a bare lowercase hostname.
 * Accepts "Example.com", "https://www.example.com/path", "example.com:8080". Returns null when it is not a hostname.
 */
export function normalizeDomain(raw: string | null | undefined): string | null {
  let s = (raw ?? "").trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/^[^/@]*@/, "");
  s = s.split(/[/?#]/)[0].replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  if (s.startsWith("www.")) s = s.slice(4);
  if (s.length < 3 || s.length > 100) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,22}[a-z0-9]$/.test(s)) return null;
  return s;
}

/**
 * Hostname of a Referer header value: lower-cased, at most 100 characters, "" when missing or unusable.
 * Only http(s) referrers count. Nothing but the hostname is kept (no path, no query).
 */
export function refHostOf(referer: string | null | undefined): string {
  if (!referer) return "";
  try {
    const u = new URL(referer);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    const h = u.hostname.toLowerCase().replace(/\.$/, "");
    if (!h || !/^[a-z0-9.:[\]-]+$/.test(h)) return "";
    return h.slice(0, 100);
  } catch {
    return "";
  }
}
