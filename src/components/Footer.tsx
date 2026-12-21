import { predictionText } from "@/i18n/predictions";
import Link from "next/link";
import { Mark, Wordmark } from "./Logo";
import { ToolIcon } from "./ToolIcon";
import type { Locale } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { availability, linker } from "@/i18n/content";
import { LanguageSuggestion, LanguageSwitcher } from "./i18n/LanguageSwitcher";

export const COLS: { title: string; links: [string, string][] }[] = [
  { title: "Report & check", links: [["/report-now", "Report a CS2 player"], ["/rp", "Report shortcut (rp)"], ["/cs2-report-bot", "CS2 report bots explained"], ["/steam-profile-checker", "Steam profile checker"], ["/vac-ban-checker", "VAC ban checker"], ["/cs2-map-rank-checker", "Map rank checker"], ["/cs2-premier-rating-checker", "Premier rating checker"], ["/cs2-player-rank-compare", "Compare two players"], ["/steamid-converter", "SteamID converter"], ["/steamid-finder", "SteamID finder"], ["/cs2-inventory-value", "Inventory value"], ["/inventory-leaderboard", "Inventory leaderboard"]] },
  { title: "Tools", links: [["/tools", "All tools"], ["/cs2-crosshair-generator", "Crosshair generator"], ["/cs2-sensitivity-converter", "Sensitivity converter"], ["/configs", "Config library"], ["/skins", "Skin reference & prices"], ["/stickers", "Sticker reference"], ["/commands", "Console commands"], ["/maps", "Map callouts"], ["/lineups", "Grenade lineups"], ["/weapons", "Weapon stats"], ["/match-prep", "Before match checklist"], ["/training", "Training Academy"], ["/teams", "Team Finder"], ["/tournaments", "Tournaments"], ["/status", "CS2 server status"]] },
  { title: "Learn", links: [["/guides", "Guides"], ["/news", "News & patch notes"], ["/patch-tracker", "Patch tracker"], ["/briefing", "Daily briefing"], ["/esports", "Esports"], ["/pro-settings", "Pro settings"], ["/research", "Research"], ["/news/rss.xml", "RSS feed"]] },
  { title: "Company", links: [["/about", "About & methodology"], ["/contact", "Contact & support"], ["/contact?category=partnership#partnerships", "Partnerships"], ["/roadmap", "Roadmap"], ["/feedback", "Suggest a feature"], ["/report-abuse", "Report abuse"], ["/media-kit", "Media kit"], ["/security", "Security"], ["/embed", "Embed our tools"], ["/widgets", "Widgets for your site"], ["/developers", "Developer API"], ["/giveaway", "Giveaway"]] },
  { title: "Legal", links: [["/privacy", "Privacy notice"], ["/terms", "Terms of use"], ["/acceptable-use", "Acceptable use"], ["/disclaimer", "Disclaimer"], ["/refund-policy", "Payments & refunds"], ["/giveaway/rules", "Giveaway rules"]] },
];

export function Footer({ locale = "en" }: { locale?: Locale }) {
  // Localized pages translate labels and keep links in the locale where a translation exists; English is unchanged.
  const t = getT(locale);
  const L = linker(locale);
  const available = availability();
  return (
    <footer className="mt-24 border-t border-line bg-ink-2">
      <div className="container-x py-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.3fr_3fr]">
          <div>
            <div className="flex items-center gap-2.5"><Mark size={36} /><Wordmark className="text-2xl" /></div>
            <p className="eyebrow mt-3">{t("footer.tagline", "Play Fair. Fight Cheaters.")}</p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-mute">
              {t("footer.independent", "CS2Police is an independent community service. It is not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency. Counter-Strike and Steam are trademarks of Valve Corporation.")}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-mute">{t("footer.massReport", "Prepare a free private draft. Submit it yourself on Steam or in CS2. CS2Police never sends reports or guarantees bans.")}</p>
          </div>
          <nav aria-label={t("footer.nav", "Footer")} className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-5">
            {COLS.map((c) => (
              <div key={c.title}>
                <h2 className="text-xs font-bold uppercase tracking-widest text-dim" style={{ fontFamily: "var(--font-mono)" }}>{t(`footer.col:${c.title}`, c.title)}</h2>
                <ul className="mt-3 grid gap-0.5">
                  {c.title === "Learn" && <li><Link href={L("/cs2-predictions")} prefetch={false} className="flex min-h-9 items-center gap-2 py-1 text-sm text-blue-2"><ToolIcon slug="esports" small />{predictionText[locale].title}</Link></li>}
                  {c.links.map(([href, label]) => (
                    <li key={href}><Link href={L(href)} prefetch={false} className="flex min-h-9 items-center gap-2 py-1 text-sm text-mute hover:text-blue-2">
                      <ToolIcon slug={href.slice(1)} small />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{t(`footer:${href}`, label)}</span>
                    </Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-dim">
          <p>© {new Date().getFullYear()} CS2Police.com. {t("footer.data", "Public Steam data is shown as provided by the Steam Web API with a timestamp.")}</p>
          <p className="flex gap-4"><Link href="/sitemap.xml" prefetch={false} className="hover:text-blue-2">{t("footer.sitemap", "Sitemap")}</Link><Link href="/llms.txt" prefetch={false} className="hover:text-blue-2">llms.txt</Link></p>
        </div>
        <div className="mt-4 flex flex-wrap items-start gap-x-5 gap-y-3 text-sm text-mute">
          <details className="max-w-md"><summary className="cursor-pointer text-blue-2">{t("save.site", "Save CS2Police")}</summary><p className="mt-2">{t("save.tip", "Bookmark this page with Ctrl+D or ⌘D. On iPhone, use Safari’s Share menu and Add Bookmark. In Chrome on Android, tap the bookmark star in the menu.")}</p></details>
          <Link href="/supporter" hrefLang="en" prefetch={false} className="text-blue-2 underline">{t("supporter.nav", "Steam name perks")}{locale !== "en" ? " (EN)" : ""}</Link>
        </div>
        <div className="mt-4 text-xs text-mute"><LanguageSwitcher available={available} /></div>
      </div>
      <LanguageSuggestion available={available} />
    </footer>
  );
}
