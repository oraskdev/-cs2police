import { enabledModuleTools } from "./faceit";
import { env } from "./env";
import { db } from "./db";
import { LIVE_TOOLS } from "@/tools/registry";
import { DEPARTMENTS, departmentPath } from "@/tools/departments";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { getSetting } from "./settings";
import { indexableBoardPaths } from "./inventory";
import { indexableEsportsPaths } from "./esports/data";
import { lastRoadmapUpdate } from "./feedback";
import { LIBRARY_INDEX_MIN, indexableConfigs } from "./config-library/server";

export type SitemapUrl = { loc: string; lastmod?: string };
const LAUNCH = "2026-12-06";
const DEPARTMENTS_UPDATED = "2026-12-09";

/** Child sitemaps. Only canonical, indexable, 200-status URLs are ever listed. */
export const SITEMAP_NAMES = ["pages", "tools", "guides", "news", "maps", "commands", "lineups", "settings", "languages", "esports", "configs"] as const;
export type SitemapName = (typeof SITEMAP_NAMES)[number];

const STATIC_PAGES: [string, string][] = [
  ["/", "2026-12-09"], ["/report-now", "2026-12-09"], ["/tools", "2026-12-09"], ["/cs2-report-bot", "2026-12-09"], ["/guides", LAUNCH], ["/news", LAUNCH], ["/maps", LAUNCH], ["/commands", LAUNCH], ["/research", LAUNCH],
  ["/about", LAUNCH], ["/contact", LAUNCH], ["/report-abuse", LAUNCH], ["/privacy", LAUNCH], ["/terms", LAUNCH], ["/acceptable-use", LAUNCH], ["/disclaimer", LAUNCH], ["/refund-policy", LAUNCH], ["/security", LAUNCH], ["/media-kit", LAUNCH], ["/embed", LAUNCH], ["/widgets", LAUNCH], ["/developers", LAUNCH],
  ["/giveaway", LAUNCH], ["/giveaway/rules", LAUNCH], ["/rp", LAUNCH],
  ["/training", "2026-12-09"],
  ["/match-prep", "2026-12-09"],
];

export async function sitemapUrls(name: SitemapName): Promise<SitemapUrl[]> {
  const o = env.origin;
  switch (name) {
    case "pages":
      return [
        ...STATIC_PAGES.map(([p, d]) => ({ loc: `${o}${p === "/" ? "/" : p}`, lastmod: d })),
        // Tool department landing pages (/tools/{department}).
        ...DEPARTMENTS.map((d) => ({ loc: `${o}${departmentPath(d.slug)}`, lastmod: DEPARTMENTS_UPDATED })),
        // Inventory leaderboards are listed only while they are indexable (enough opted-in entries, tools switched on).
        ...((await getSetting("flag.inventory_lookup")) ? await indexableBoardPaths().catch(() => []) : []).map((p) => ({ loc: `${o}${p}` })),
        // The public roadmap is listed only once it has at least one approved item (an empty roadmap is noindex).
        ...(await lastRoadmapUpdate().then((d) => (d ? [{ loc: `${o}/roadmap`, lastmod: d.toISOString().slice(0, 10) }] : [])).catch(() => [])),
      ];
    case "tools": {
      const overrides = await getSetting("tools.overrides");
      return [...LIVE_TOOLS, ...(await enabledModuleTools())].filter((t) => t.slug !== "report-cs2-player" && !overrides[t.slug]?.disabled).map((t) => ({ loc: `${o}/${t.slug}`, lastmod: t.updated }));
    }
    case "guides":
      return GUIDES.map((g) => ({ loc: `${o}/guides/${g.slug}`, lastmod: g.updated }));
    case "news": {
      const rows = await db.contentItem.findMany({ where: { type: "NEWS", status: "PUBLISHED", noindex: false, locale: "en" }, select: { slug: true, updatedAt: true }, orderBy: { publishedAt: "desc" }, take: 45000 }).catch(() => []);
      return rows.map((r) => ({ loc: `${o}/news/${r.slug}`, lastmod: r.updatedAt.toISOString().slice(0, 10) }));
    }
    case "maps":
      return MAPS.map((m) => ({ loc: `${o}/maps/${m.slug}`, lastmod: m.updated }));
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
    case "lineups":
    case "settings":
    case "languages":
      return [];
  }
}

export function urlsetXml(urls: SitemapUrl[]): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.slice(0, 45000).map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
}
