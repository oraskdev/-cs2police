import { predictionText } from "@/i18n/predictions";
import { fixtures } from "./predictions/fixtures";
import { enabled, salesEnabled } from "./predictions/guessfc";
import { CONTENT } from "@/i18n/content";
import { revise, revisionKey, type Revisions, type SourceUrl } from "./page-revisions";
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
import { hiddenFromGoogle, indexedNewsPaths, newsKept } from "./google-focus";

export type SitemapUrl = { loc: string; lastmod?: string; image?: string; news?: { title: string; published: string } };
const LAUNCH = "2026-12-06";
const MAP_TRAINING_UPDATED = "2026-12-09";

/** Child sitemaps. Only canonical, indexable, 200-status URLs are ever listed. */
export const SITEMAP_NAMES = ["pages", "tools", "guides", "news", "maps", "commands", "lineups", "settings", "languages", "esports", "configs", "weapons"] as const;
export type SitemapName = (typeof SITEMAP_NAMES)[number];

/** Skin and sticker reference pages are listed in numbered chunks (skins-1, skins-2 … stickers-1 …). */
export const CATALOG_CHUNK = 5000;
const LANGUAGE_CHUNK = 10000;
const LANGUAGE_NAME = /^languages(?:-([2-9]|[1-9]\d{1,3}))?$/;
const CHUNK_RE = /^(skins|stickers)-([1-9]\d{0,3})$/;

/** Every child sitemap that currently exists: the fixed sections plus one per catalogue chunk with at least one URL. */
export async function sitemapChildren(): Promise<string[]> {
  const cat = await indexableCatalog();
  const chunks = (prefix: string, n: number) => Array.from({ length: Math.ceil(n / CATALOG_CHUNK) }, (_, i) => `${prefix}-${i + 1}`);
  const parts = Math.ceil((await reviewedPages()).length / LANGUAGE_CHUNK);
  const extra = Array.from({ length: Math.max(0, parts - 1) }, (_, i) => "languages-" + (i + 2));
  return [...SITEMAP_NAMES, ...extra, ...chunks("skins", cat.skin.length), ...chunks("stickers", cat.sticker.length)];
}

export function isSitemapName(name: string): boolean {
  return (SITEMAP_NAMES as readonly string[]).includes(name) || LANGUAGE_NAME.test(name) || CHUNK_RE.test(name);
}

const STATIC_PAGES: [string, string][] = [
  ["/cs2-report-bot", "2026-12-09"], ["/guides", LAUNCH], ["/news", LAUNCH], ["/maps", LAUNCH], ["/commands", LAUNCH], ["/research", LAUNCH],
  ["/about", "2026-12-11"], ["/contact", LAUNCH], ["/report-abuse", LAUNCH], ["/privacy", "2026-12-27"], ["/terms", "2026-12-17"], ["/acceptable-use", LAUNCH], ["/disclaimer", LAUNCH], ["/refund-policy", "2026-12-17"], ["/security", LAUNCH], ["/media-kit", LAUNCH], ["/embed", LAUNCH], ["/widgets", LAUNCH], ["/developers", LAUNCH],
  ["/cs2-cheat-checker", "2026-12-28"], ["/giveaway", "2026-12-27"], ["/giveaway/rules", "2026-12-27"], ["/rp", LAUNCH],
  ["/training", "2026-12-09"],
  ["/match-prep", "2026-12-09"],
];

/** Every provider uses the same eligibility and canonical URL rules as the public XML. */
async function sources(name: string, tools?: Awaited<ReturnType<typeof toolDiscovery>>): Promise<(SitemapUrl & SourceUrl)[]> {
  const o = env.origin;
  const languages = LANGUAGE_NAME.exec(name);
  if (languages) {
    const start = (Number(languages[1] ?? 1) - 1) * LANGUAGE_CHUNK;
    const pages = (await reviewedPages()).sort((a, b) =>
      (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0) ||
      a.path.localeCompare(b.path) || a.locale.localeCompare(b.locale));
    return pages.slice(start, start + LANGUAGE_CHUNK).map(p => ({
      loc: o + localizedPath(p.locale, p.path), revision: [CONTENT[p.locale][p.path], p.updatedAt],
      ...(p.path.startsWith("/news/") ? { image: o + newsImage(p.path.slice(6)) } : {}),
      ...(p.updatedAt ? { lastmod: p.updatedAt.toISOString().slice(0, 10) } : {}),
    }));
  }
  const chunk = CHUNK_RE.exec(name);
  if (chunk) {
    const kind = chunk[1] === "skins" ? "skin" : "sticker";
    const n = Number(chunk[2]);
    const all = (await indexableCatalog())[kind];
    return all.slice((n - 1) * CATALOG_CHUNK, n * CATALOG_CHUNK).map((x) => ({ loc: `${o}/${chunk[1]}/${x.slug}`, lastmod: x.lastmod, revision: x.revision }));
  }
  switch (name) {
    case "pages": {
      const { snapshot } = tools ?? await toolDiscovery();
      const news = await db.contentItem.findMany({
        where: { type: "NEWS", status: "PUBLISHED", locale: "en" }, orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
        select: { slug: true, updatedAt: true }, take: 61,
      });
      const giveaway = await db.giveaway.findFirst({
        where: { status: { not: "DRAFT" }, NOT: { slug: "january-2027-knife-gloves", startsAt: { gt: new Date() } } }, orderBy: { createdAt: "desc" },
        select: { title: true, prizeText: true, winnersCount: true, startsAt: true, endsAt: true, status: true, bonusNameTag: true, bonusTickets: true, rulesExtra: true },
      });
      const promo = giveaway ? [giveaway, giveaway.startsAt <= new Date(), giveaway.endsAt <= new Date()] : null;
      const hubs: Record<string, unknown> = {
        "/news": news, "/guides": GUIDES, "/maps": MAPS, "/commands": COMMANDS,
        "/giveaway": promo, "/giveaway/rules": promo,
      };
      const revisions: Record<string, unknown> = {
        "/": [snapshot["/"].digest, news.slice(0, 3), promo, GUIDES.slice(0, 6)], "/tools": [snapshot["/tools"].digest,"demo-review-2026-12-27"],
      };
      return [
        ...["/", "/tools"].map((path) => ({ loc: o + path, lastmod: snapshot[path].lastmod, revision: revisions[path] })),
        // The report form also exists independently of the optional directory listing.
        ...(!snapshot["/report-now"] ? [{ loc: o + "/report-now", lastmod: "2026-12-09" }] : []),
        { loc: `${o}/cs2-predictions`, lastmod: "2026-12-17", revision: [predictionText.en, enabled(), salesEnabled(), (await fixtures()).map(m=>[m.id,m.date,m.event,m.format,m.teams])] },
        { loc: `${o}/supporter` },
        { loc: `${o}/chrome-extension`, lastmod: "2026-12-27", revision: "report-helper-1.5.0" },
        ...STATIC_PAGES.map(([p, d]) => ({ loc: `${o}${p === "/" ? "/" : p}`, lastmod: d, revision: hubs[p] })),
        // Tool department landing pages (/tools/{department}).
        ...DEPARTMENTS.map((d) => ({ loc: `${o}${departmentPath(d.slug)}`, lastmod: snapshot[departmentPath(d.slug)].lastmod, revision: snapshot[departmentPath(d.slug)].digest })),
        // Inventory leaderboards are listed only while they are indexable (enough opted-in entries, tools switched on).
        ...((await getSetting("flag.inventory_lookup")) ? await indexableBoardPaths() : []).map((p) => ({ loc: `${o}${p}` })),
        // The public roadmap is listed only once it has at least one approved item (an empty roadmap is noindex).
        ...(await lastRoadmapUpdate().then((d) => (d ? [{ loc: `${o}/roadmap`, lastmod: d.toISOString().slice(0, 10), revision: d }] : []))),
        // Skin and sticker hubs, once the catalogue is imported. The sticker hub stays listed while its detail pages
        // are noindex (INDEX_STICKER_DETAILS): the searchable list itself is a useful page.
        ...(await indexableCatalog().then((c) => [...(c.skin.length ? [{ loc: `${o}/skins`, revision: c.skin.length }] : []), ...(c.sticker.length || c.skin.length ? [{ loc: `${o}/stickers`, revision: c.sticker.length || c.skin.length }] : [])])),
      ];
    }
    case "tools": {
      const { snapshot } = tools ?? await toolDiscovery();
      return Object.entries(snapshot)
        .filter(([path]) => path !== "/" && path !== "/tools" && !path.startsWith("/tools/"))
        .map(([path, entry]) => ({ loc: o + path, lastmod: entry.lastmod, revision: entry.digest }));
    }
    case "guides":
      return GUIDES.map((g) => ({ loc: `${o}/guides/${g.slug}`, lastmod: g.updated, revision: ["how-to-report-a-cheater-in-cs2","how-to-review-your-own-cs2-demos","how-to-watch-and-download-cs2-demos"].includes(g.slug) ? [g,"demo-review-2026-12-27"] : g }));
    case "news": {
      const rows = await db.contentItem.findMany({
        where: { type: "NEWS", status: "PUBLISHED", noindex: false, locale: "en" },
        select: { slug: true, updatedAt: true, title: true, publishedAt: true, createdAt: true, canonicalOverride: true },
        orderBy: { publishedAt: "desc" }, take: 45000,
      });
      const indexed = await indexedNewsPaths();
      return rows.filter((r) => (!r.canonicalOverride || r.canonicalOverride === `/news/${r.slug}`) && newsKept(r, indexed.has(`/news/${r.slug}`))).map((r) => ({
        loc: `${o}/news/${r.slug}`, lastmod: r.updatedAt.toISOString().slice(0, 10), revision: r.updatedAt,
        image: o + newsImage(r.slug),
        news: { title: r.title, published: (r.publishedAt ?? r.createdAt).toISOString() },
      }));
    }
    case "maps":
      return [
        ...MAPS.map((m) => ({ loc: `${o}/maps/${m.slug}`, lastmod: m.updated, revision: m })),
        ...MAPS.map((m) => ({ loc: `${o}/maps/${m.slug}/training`, lastmod: MAP_TRAINING_UPDATED, revision: m })),
      ];
    // Weapon reference: the index plus one page per firearm, all from game-file data.
    case "weapons":
      return [{ loc: `${o}/weapons`, revision: WEAPONS, lastmod: WEAPONS_UPDATED }, ...WEAPONS.map((w) => ({ loc: `${o}/weapons/${w.slug}`, revision: w, lastmod: WEAPONS_UPDATED }))];
    // Only lineups with complete data and an author instruction get a page (see src/content/lineups/pages.ts).
    case "lineups":
      return [
        { loc: `${o}/lineups`, revision: PAGE_LINEUPS, lastmod: LINEUP_PAGES_UPDATED },
        ...LINEUP_PAGE_MAPS.map((m) => ({ loc: `${o}/lineups/${m}`, revision: PAGE_LINEUPS.filter((l) => l.map === m), lastmod: LINEUP_PAGES_UPDATED })),
        ...PAGE_LINEUPS.map((l) => ({ loc: `${o}${lineupPath(l)}`, revision: l, lastmod: LINEUP_PAGES_UPDATED })),
      ];
    case "commands":
      return COMMANDS.map((c) => ({ loc: `${o}/commands/${c.slug}`, lastmod: c.updated, revision: c }));
    // Esports hub and detail pages with enough cached PandaScore data; thin pages are noindex and left out.
    case "esports":
      return (await indexableEsportsPaths()).map((p) => ({ loc: `${o}${p.path}`, lastmod: p.lastmod, revision: p.revision }));
    // Community config library: approved configs with a useful description or a drawable crosshair. The /configs index
    // itself is listed only once it has enough of them (below that it is noindex).
    case "configs": {
      const rows = await indexableConfigs();
      return [
        ...(rows.length >= LIBRARY_INDEX_MIN ? [{ loc: `${o}/configs`, revision: rows, lastmod: rows.map((r) => r.lastmod).sort().at(-1) }] : []),
        ...rows.map((r) => ({ loc: `${o}/configs/${r.slug}`, lastmod: r.lastmod, revision: r.revision })),
      ];
    }
    // Sections that exist in the plan but have no quality-passed pages yet stay valid and empty.
    case "settings":
      return [];
    default:
      return [];
  }
}

export async function sitemapSection(name: string, tools?: Awaited<ReturnType<typeof toolDiscovery>>, today = new Date().toISOString().slice(0, 10)) {
  // Pages hidden from Google stay online but are never listed (src/lib/google-focus.ts).
  const rows = (await sources(name, tools)).filter((r) => !hiddenFromGoogle(r.loc.slice(env.origin.length) || "/"));
  if (rows.length > 45000) throw new Error("Split oversized sitemap: " + name);
  const prior = await db.setting.findUnique({ where: { key: revisionKey(name) } });
  const previous = (prior?.value ?? null) as Revisions | null;
  const result = revise(name, rows, env.origin, previous, today);
  return { ...result, initial: !previous };
}

export async function sitemapUrls(name: string): Promise<SitemapUrl[]> {
  return (await sitemapSection(name)).urls;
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
