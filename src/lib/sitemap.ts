import { newsImage } from "./news-media";
import { toolDiscovery } from "./tool-discovery";
import { env } from "./env";
import { db } from "./db";
import { DEPARTMENTS, departmentPath } from "@/tools/departments";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { WEAPONS, WEAPONS_UPDATED } from "@/content/weapons";
import { LINEUP_PAGES_UPDATED, LINEUP_PAGE_MAPS, PAGE_LINEUPS, lineupPath } from "@/content/lineups/pages";
import { getSetting } from "./settings";
import { indexableBoardPaths } from "./inventory";
import { indexableEsportsPaths } from "./esports/data";
import { lastRoadmapUpdate } from "./feedback";
import { LIBRARY_INDEX_MIN, indexableConfigs } from "./config-library/server";
import { indexableCatalog } from "./skins/catalog";
import { reviewedPages } from "./i18n-review";
import { localizedPath } from "@/i18n/pages";

export type SitemapUrl = { loc: string; lastmod?: string; image?: string; news?: { title: string; published: string } };
const LAUNCH = "2026-12-06";
const MAP_TRAINING_UPDATED = "2026-12-09";

/** Child sitemaps. Only canonical, indexable, 200-status URLs are ever listed. */
export const SITEMAP_NAMES = ["pages", "tools", "guides", "news", "maps", "commands", "lineups", "settings", "languages", "esports", "configs", "weapons"] as const;
export type SitemapName = (typeof SITEMAP_NAMES)[number];

/** Skin and sticker reference pages are listed in numbered chunks (skins-1, skins-2 … stickers-1 …). */
export const CATALOG_CHUNK = 5000;
const CHUNK_RE = /^(skins|stickers)-([1-9]\d{0,3})$/;

/** Every child sitemap that currently exists: the fixed sections plus one per catalogue chunk with at least one URL. */
export async function sitemapChildren(): Promise<string[]> {
  const cat = await indexableCatalog().catch(() => ({ skin: [], sticker: [] }));
  const chunks = (prefix: string, n: number) => Array.from({ length: Math.ceil(n / CATALOG_CHUNK) }, (_, i) => `${prefix}-${i + 1}`);
  return [...SITEMAP_NAMES, ...chunks("skins", cat.skin.length), ...chunks("stickers", cat.sticker.length)];
}

export function isSitemapName(name: string): boolean {
  return (SITEMAP_NAMES as readonly string[]).includes(name) || CHUNK_RE.test(name);
}

const STATIC_PAGES: [string, string][] = [
  ["/cs2-report-bot", "2026-12-09"], ["/guides", LAUNCH], ["/news", LAUNCH], ["/maps", LAUNCH], ["/commands", LAUNCH], ["/research", LAUNCH],
  ["/about", "2026-12-11"], ["/contact", LAUNCH], ["/report-abuse", LAUNCH], ["/privacy", LAUNCH], ["/terms", LAUNCH], ["/acceptable-use", LAUNCH], ["/disclaimer", LAUNCH], ["/refund-policy", LAUNCH], ["/security", LAUNCH], ["/media-kit", LAUNCH], ["/embed", LAUNCH], ["/widgets", LAUNCH], ["/developers", LAUNCH],
  ["/giveaway", LAUNCH], ["/giveaway/rules", LAUNCH], ["/rp", LAUNCH],
  ["/training", "2026-12-09"],
  ["/match-prep", "2026-12-09"],
];

export async function sitemapUrls(name: SitemapName | string): Promise<SitemapUrl[]> {
  const o = env.origin;
  const chunk = CHUNK_RE.exec(name);
  if (chunk) {
    const kind = chunk[1] === "skins" ? "skin" : "sticker";
    const n = Number(chunk[2]);
    const all = (await indexableCatalog().catch(() => ({ skin: [], sticker: [] })))[kind];
    return all.slice((n - 1) * CATALOG_CHUNK, n * CATALOG_CHUNK).map((x) => ({ loc: `${o}/${chunk[1]}/${x.slug}`, lastmod: x.lastmod }));
  }
  switch (name) {
    case "pages": {
      const { snapshot } = await toolDiscovery();
      return [
        ...["/", "/tools"].map((path) => ({ loc: o + path, lastmod: snapshot[path].lastmod })),
        // The report form also exists independently of the optional directory listing.
        ...(!snapshot["/report-now"] ? [{ loc: o + "/report-now", lastmod: "2026-12-09" }] : []),
        { loc: `${o}/supporter` },
        { loc: `${o}/chrome-extension` },
        ...STATIC_PAGES.map(([p, d]) => ({ loc: `${o}${p === "/" ? "/" : p}`, lastmod: d })),
        // Tool department landing pages (/tools/{department}).
        ...DEPARTMENTS.map((d) => ({ loc: `${o}${departmentPath(d.slug)}`, lastmod: snapshot[departmentPath(d.slug)].lastmod })),
        // Inventory leaderboards are listed only while they are indexable (enough opted-in entries, tools switched on).
        ...((await getSetting("flag.inventory_lookup")) ? await indexableBoardPaths().catch(() => []) : []).map((p) => ({ loc: `${o}${p}` })),
        // The public roadmap is listed only once it has at least one approved item (an empty roadmap is noindex).
        ...(await lastRoadmapUpdate().then((d) => (d ? [{ loc: `${o}/roadmap`, lastmod: d.toISOString().slice(0, 10) }] : [])).catch(() => [])),
        // Skin and sticker hubs, once the catalogue has indexable reference pages.
        ...(await indexableCatalog().then((c) => [...(c.skin.length ? [{ loc: `${o}/skins` }] : []), ...(c.sticker.length ? [{ loc: `${o}/stickers` }] : [])]).catch(() => [])),
      ];
    }
    case "tools": {
      const { snapshot } = await toolDiscovery();
      return Object.entries(snapshot)
        .filter(([path]) => path !== "/" && path !== "/tools" && !path.startsWith("/tools/"))
        .map(([path, entry]) => ({ loc: o + path, lastmod: entry.lastmod }));
    }
    case "guides":
      return GUIDES.map((g) => ({ loc: `${o}/guides/${g.slug}`, lastmod: g.updated }));
    case "news": {
      const rows = await db.contentItem.findMany({
        where: { type: "NEWS", status: "PUBLISHED", noindex: false, locale: "en" },
        select: { slug: true, updatedAt: true, title: true, publishedAt: true, createdAt: true, canonicalOverride: true },
        orderBy: { publishedAt: "desc" }, take: 45000,
      });
      return rows.filter((r) => !r.canonicalOverride || r.canonicalOverride === `/news/${r.slug}`).map((r) => ({
        loc: `${o}/news/${r.slug}`, lastmod: r.updatedAt.toISOString().slice(0, 10),
        image: o + newsImage(r.slug),
        news: { title: r.title, published: (r.publishedAt ?? r.createdAt).toISOString() },
      }));
    }
    case "maps":
      return [
        ...MAPS.map((m) => ({ loc: `${o}/maps/${m.slug}`, lastmod: m.updated })),
        ...MAPS.map((m) => ({ loc: `${o}/maps/${m.slug}/training`, lastmod: MAP_TRAINING_UPDATED })),
      ];
    // Weapon reference: the index plus one page per firearm, all from game-file data.
    case "weapons":
      return [{ loc: `${o}/weapons`, lastmod: WEAPONS_UPDATED }, ...WEAPONS.map((w) => ({ loc: `${o}/weapons/${w.slug}`, lastmod: WEAPONS_UPDATED }))];
    // Only lineups with complete data and an author instruction get a page (see src/content/lineups/pages.ts).
    case "lineups":
      return [
        { loc: `${o}/lineups`, lastmod: LINEUP_PAGES_UPDATED },
        ...LINEUP_PAGE_MAPS.map((m) => ({ loc: `${o}/lineups/${m}`, lastmod: LINEUP_PAGES_UPDATED })),
        ...PAGE_LINEUPS.map((l) => ({ loc: `${o}${lineupPath(l)}`, lastmod: LINEUP_PAGES_UPDATED })),
      ];
    case "commands":
      return COMMANDS.map((c) => ({ loc: `${o}/commands/${c.slug}`, lastmod: c.updated }));
    // Esports hub and detail pages with enough cached PandaScore data; thin pages are noindex and left out.
    case "esports":
      return (await indexableEsportsPaths().catch(() => [])).map((p) => ({ loc: `${o}${p.path}`, lastmod: p.lastmod }));
    // Community config library: approved configs with a useful description or a drawable crosshair. The /configs index
    // itself is listed only once it has enough of them (below that it is noindex).
    case "configs": {
      const rows = await indexableConfigs().catch(() => []);
      return [
        ...(rows.length >= LIBRARY_INDEX_MIN ? [{ loc: `${o}/configs`, lastmod: rows.map((r) => r.lastmod).sort().at(-1) }] : []),
        ...rows.map((r) => ({ loc: `${o}/configs/${r.slug}`, lastmod: r.lastmod })),
      ];
    }
    // Sections that exist in the plan but have no quality-passed pages yet stay valid and empty.
    // Localized pages (spec section 30): only translations a person has reviewed. Machine translations are noindex.
    case "languages":
      return (await reviewedPages().catch(() => [])).map((p) => ({ loc: `${o}${localizedPath(p.locale, p.path)}`, ...(p.updatedAt ? { lastmod: p.updatedAt.toISOString().slice(0, 10) } : {}) }));
    case "settings":
      return [];
    default:
      return [];
  }
}

export function urlsetXml(urls: SitemapUrl[], now = Date.now()): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const namespaces = urls.some((u) => u.image || u.news)
    ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"' : "";
  let count = 0;
  const entries = urls.slice(0, 45000).map((u) => {
    const lastmod = u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : "";
    const image = u.image ? `<image:image><image:loc>${esc(u.image)}</image:loc></image:image>` : "";
    let news = "";
    if (u.news && count < 1000) {
      const age = now - Date.parse(u.news.published);
      if (age >= 0 && age < 48 * 3600000) {
        count++;
        news = `<news:news><news:publication><news:name>CS2Police</news:name><news:language>en</news:language></news:publication><news:publication_date>${u.news.published}</news:publication_date><news:title>${esc(u.news.title)}</news:title></news:news>`;
      }
    }
    return `  <url><loc>${esc(u.loc)}</loc>${lastmod}${news}${image}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${namespaces}>\n${entries.join("\n")}\n</urlset>\n`;
}
