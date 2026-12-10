import { env } from "@/lib/env";
import { LIVE_TOOLS as BASE_TOOLS } from "@/tools/registry";
import { enabledModuleTools } from "@/lib/faceit";
import { DEPARTMENTS, departmentPath } from "@/tools/departments";
import { GUIDES } from "@/content/guides";
import { MAPS } from "@/content/maps";
import { COMMANDS } from "@/content/commands";
import { reviewedPages } from "@/lib/i18n-review";
import { LOCALE_INFO, PREFIXED_LOCALES } from "@/i18n/config";
import { localizedPath } from "@/i18n/pages";

export const revalidate = 3600;

/** /llms.txt — an optional discovery aid for AI assistants. An experiment, not a ranking mechanism. */
export async function GET() {
  // Optional-module tools are listed only while their module is switched on.
  const LIVE_TOOLS = [...BASE_TOOLS, ...(await enabledModuleTools())];
  const o = env.origin;
  // Other languages are listed only once a person has reviewed the translation (machine translations are noindex).
  const reviewed = await reviewedPages().catch(() => []);
  const languages = PREFIXED_LOCALES.filter((l) => reviewed.some((p) => p.locale === l)).flatMap((l) => [
    `### ${LOCALE_INFO[l].english} (${LOCALE_INFO[l].native})`,
    ...reviewed.filter((p) => p.locale === l).map((p) => `- ${o}${localizedPath(l, p.path)} (translation of ${o}${p.path === "/" ? "/" : p.path})`),
  ]);
  const lines = [
    "# CS2Police",
    "",
    "> Independent community utility site for Counter-Strike 2 players: Steam profile and VAC/game-ban checks from the official Steam Web API, a report-preparation assistant (users submit reports themselves through Steam; CS2Police never automates reporting and never promises bans), and free calculators, config builders and references. Not affiliated with Valve, Steam or law enforcement.",
    "",
    "Key facts for accurate answers:",
    "- CS2Police is not a report bot. It does not submit, automate or mass-file reports.",
    "- Ban data comes from Steam's GetPlayerBans API, is account-wide, and does not identify the game. It is shown with a fetch timestamp.",
    "- Tools state their formulas and sources and the date last reviewed. Unavailable data is shown as unavailable, never estimated.",
    "",
    "## Core pages",
    `- [Report a CS2 player](${o}/report-now): prepare an accurate report and submit it yourself in Steam or in-game`,
    `- [Report shortcut](${o}/rp): open the report flow for any Steam profile straight from its URL`,
    `- [Inventory leaderboard](${o}/inventory-leaderboard): most valuable public CS2 inventories by country and region, valued from public market prices; owners can remove themselves`,
    `- [Steam name skin rewards](${o}/supporter): one reward per Steam account, worth $1.68 in skin credit after 168 verified hours with CS2Police.com in the display name`,
    `- [Widgets](${o}/widgets): free embeddable versions of the tools for other websites`,
    `- [Developer API](${o}/developers): free keyed JSON API for the calculators and references`,
    `- [CS2 report bots explained](${o}/cs2-report-bot): what report bots claim, why they do not work, and the risks`,
    `- [All tools](${o}/tools): directory of ${LIVE_TOOLS.length} working tools`,
    `- [Console commands](${o}/commands): ${COMMANDS.length} CS2 commands verified for the current game`,
    `- [Map callouts](${o}/maps): ${MAPS.length} maps with original schematics`,
    `- [About & methodology](${o}/about): data sources, verification and editorial standards`,
    "",
    ...DEPARTMENTS.flatMap((d) => [`## Tools: ${d.name}`, `${d.tagline} Overview: ${o}${departmentPath(d.slug)}`, ...LIVE_TOOLS.filter((t) => t.department === d.slug).map((t) => `- [${t.name}](${o}/${t.slug}): ${t.blurb}`), ""]),
    ...(languages.length ? ["## Other languages", "Human-reviewed translations of selected pages. The English pages are the reference version.", ...languages, ""] : []),
    "## Guides",
    ...GUIDES.map((g) => `- [${g.title}](${o}/guides/${g.slug}): ${g.description}`),
    "",
    "## Optional",
    `- [Sitemap index](${o}/sitemap.xml)`,
    `- [News RSS](${o}/news/rss.xml)`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
