import { LIVE_TOOLS } from "@/tools/registry";
import { CATEGORY_LABEL } from "@/tools/types";
import { MAPS } from "@/content/maps";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { CATEGORY_LABEL as WEAPON_CATEGORY, WEAPONS, rpm } from "@/content/weapons";
import { LINEUP_MAP_NAME, type LineupMap } from "@/content/lineups/types";
import { LINEUP_PAGE_MAPS, pageLineupsFor } from "@/content/lineups/pages";
import { getSetting } from "@/lib/settings";
import { publishedNews } from "@/lib/content";
import { enabledModuleTools } from "@/lib/faceit";
import { normalize } from "./fuzzy";
import type { SearchDoc, SearchIndex, SearchSource } from "./types";

const clip = (s: string, n = 100) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

/** Extra match terms: normalised, de-duplicated, minus words already in the title; capped so the index stays small. */
export function keywordString(title: string, terms: string[], max = 24): string | undefined {
  const have = new Set(normalize(title).split(" "));
  const out: string[] = [];
  for (const term of terms) {
    for (const w of normalize(term).split(" ")) {
      if (!w || have.has(w)) continue;
      have.add(w);
      out.push(w);
      if (out.length >= max) return out.join(" ");
    }
  }
  return out.length ? out.join(" ") : undefined;
}

const doc = (d: SearchDoc): SearchDoc => {
  const o: SearchDoc = { id: d.id, type: d.type, title: d.title, url: d.url };
  if (d.desc) o.desc = clip(d.desc, 72);
  if (d.kw) o.kw = d.kw;
  if (d.ref) o.ref = d.ref;
  return o;
};

/** Core pages people look for by name. Only real, public pages. */
const PAGES: { title: string; url: string; desc: string; kw: string[] }[] = [
  { title: "Report a CS2 player", url: "/report-now", desc: "Prepare an accurate cheater report, then submit it yourself on Steam.", kw: ["report cheater hacker griefer"] },
  { title: "All free CS2 tools", url: "/tools", desc: "Directory of every working calculator, generator and checker.", kw: ["tools directory list"] },
  { title: "CS2 map callouts", url: "/maps", desc: "Callout schematics for Active Duty and reserve maps.", kw: ["maps callouts"] },
  { title: "CS2 guides", url: "/guides", desc: "Plain-English guides: reporting, settings, troubleshooting.", kw: ["guides help how to"] },
  { title: "CS2 console commands", url: "/commands", desc: "Every verified console command and cvar with defaults.", kw: ["console commands cvars"] },
  { title: "CS2 weapon stats", url: "/weapons", desc: "Damage, fire rate, prices and kill tables for every gun, from the game files.", kw: ["weapons guns stats damage"] },
  { title: "CS2 grenade lineups", url: "/lineups", desc: "Smoke, flash, molotov and HE lineups by map, with practice commands.", kw: ["lineups nades smokes flashes"] },
  { title: "CS2 news", url: "/news", desc: "CS2 update and patch-note coverage.", kw: ["news updates patch notes"] },
  { title: "Roadmap and feature requests", url: "/roadmap", desc: "Approved feature suggestions with real vote counts. Suggest a feature or vote.", kw: ["roadmap feature request suggestion vote feedback"] },
  { title: "Your favorites", url: "/favorites", desc: "Starred tools, maps and categories, plus recently used tools.", kw: ["favorites starred bookmarks recent history"] },
];

/**
 * Index sources, in display-group order. To make a new section searchable, append a source here (or call
 * `registerSearchSource` from that section's server module). Pro settings and esports have no published,
 * verified entries yet, so they contribute nothing until they do. Lineups are indexed per map (not per lineup) to keep
 * the browser index small.
 */
export const SEARCH_SOURCES: SearchSource[] = [
  {
    type: "tool",
    label: "Tools",
    async load() {
      const overrides = ((await getSetting("tools.overrides").catch(() => ({}))) ?? {}) as Record<string, { disabled?: boolean }>;
      const modules = await enabledModuleTools().catch(() => []);
      return [...LIVE_TOOLS, ...modules].filter((t) => !overrides[t.slug]?.disabled && t.slug !== "report-cs2-player").map((t) =>
        doc({ id: `tool:${t.slug}`, type: "tool", title: t.name, url: `/${t.slug}`, desc: t.blurb, kw: keywordString(t.name, [t.slug, CATEGORY_LABEL[t.category], ...t.keywords]), ref: t.slug }),
      );
    },
  },
  {
    type: "page",
    label: "Pages",
    load: () => PAGES.map((p) => doc({ id: `page:${p.url}`, type: "page", title: p.title, url: p.url, desc: p.desc, kw: keywordString(p.title, p.kw) })),
  },
  {
    type: "map",
    label: "Maps",
    load: () => MAPS.map((m) => doc({ id: `map:${m.slug}`, type: "map", title: `${m.name} callouts`, url: `/maps/${m.slug}`, desc: `${m.file} · ${m.callouts.length} callouts · ${m.status === "active-duty" ? "Active Duty" : "Reserve"}`, kw: keywordString(m.name, [m.file, m.slug, "map"]), ref: m.slug })),
  },
  {
    type: "callout",
    label: "Callouts",
    load: () => MAPS.flatMap((m) => m.callouts.map((c) => doc({ id: `callout:${m.slug}:${c.id}`, type: "callout", title: `${c.name} (${m.name})`, url: `/maps/${m.slug}#callout-${c.id}`, desc: `${c.area} — ${c.description}`, kw: keywordString(c.name, [...c.aliases, "callout"]) }))),
  },
  {
    type: "weapon",
    label: "Weapons",
    load: () => WEAPONS.map((w) => doc({ id: `weapon:${w.slug}`, type: "weapon", title: `${w.name} stats`, url: `/weapons/${w.slug}`, desc: `${WEAPON_CATEGORY[w.type]} · ${w.price != null ? `$${w.price}` : "no price"} · ${w.damage} damage · ${rpm(w)} RPM`, kw: keywordString(w.name, [w.slug, w.id, WEAPON_CATEGORY[w.type], "weapon gun stats damage"]), ref: w.slug })),
  },
  {
    type: "lineup",
    label: "Lineups",
    load: () => LINEUP_PAGE_MAPS.map((m) => doc({ id: `lineup:${m}`, type: "lineup", title: `${LINEUP_MAP_NAME[m as LineupMap]} grenade lineups`, url: `/lineups/${m}`, desc: `${pageLineupsFor(m).length} smoke, flash, molotov and HE lineups with practice commands`, kw: keywordString(LINEUP_MAP_NAME[m as LineupMap], [m, "lineups nades smokes flashes molotov utility"]) })),
  },
  {
    type: "guide",
    label: "Guides",
    load: () => GUIDES.map((g) => doc({ id: `guide:${g.slug}`, type: "guide", title: g.title, url: `/guides/${g.slug}`, desc: g.description, kw: keywordString(g.title, [g.slug]) })),
  },
  {
    type: "command",
    label: "Console commands",
    load: () => COMMANDS.map((c) => doc({ id: `command:${c.slug}`, type: "command", title: c.name, url: `/commands/${c.slug}`, desc: c.summary, kw: keywordString(c.name, [c.slug, c.category]) })),
  },
  {
    type: "news",
    label: "News",
    async load() {
      const items = await publishedNews(50);
      return items.filter((n) => !n.noindex).map((n) => doc({ id: `news:${n.slug}`, type: "news", title: n.title, url: `/news/${n.slug}`, desc: n.description }));
    },
  },
];

/** Lets another section add a source at runtime (e.g. from its own server module). Replaces a source of the same type. */
export function registerSearchSource(s: SearchSource): void {
  const i = SEARCH_SOURCES.findIndex((x) => x.type === s.type);
  if (i >= 0) SEARCH_SOURCES[i] = s;
  else SEARCH_SOURCES.push(s);
}

/** Curated starting points shown while the search box is empty (not a popularity ranking). */
export const SUGGESTED = ["tool:vac-ban-checker", "tool:steam-profile-checker", "tool:cs2-crosshair-generator", "tool:cs2-sensitivity-converter", "tool:edpi-calculator", "tool:cs2-map-callouts", "page:/report-now"];

export async function buildSearchIndex(sources: SearchSource[] = SEARCH_SOURCES): Promise<SearchIndex> {
  const loaded = await Promise.all(sources.map(async (s) => {
    try { return await s.load(); } catch { return [] as SearchDoc[]; } // one failing source never breaks search
  }));
  const seen = new Set<string>();
  const docs: SearchDoc[] = [];
  for (const list of loaded) for (const d of list) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    docs.push(d);
  }
  return {
    v: 1,
    generatedAt: new Date().toISOString(),
    groups: sources.map((s) => ({ type: s.type, label: s.label })),
    suggested: SUGGESTED.filter((id) => seen.has(id)),
    docs,
  };
}
