import Link from "next/link";
import { pageMeta, organizationLd, websiteLd, faqLd, SITE_NAME, TAGLINE } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { HeroForm } from "@/components/HeroForm";
import { ToolCard } from "@/components/ToolCard";
import { SectionHead } from "@/components/ui";
import { Mark } from "@/components/Logo";
import { LIVE_TOOLS, getTool } from "@/tools/registry";
import { playerCount } from "@/lib/metrics";
import { publishedNews } from "@/lib/content";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { GiveawayHomeSection } from "@/components/giveaway/HomeSection";

export const revalidate = 300;

export const metadata = pageMeta({
  title: `${SITE_NAME}: Report CS2 Cheaters the Right Way, Free Tools`,
  absoluteTitle: true,
  ogTitle: "Report CS2 cheaters the right way",
  description: "Report a CS2 cheater, check a Steam profile for VAC and game bans, and use free CS2 tools. Paste a SteamID and file the report on CS2Police.",
  path: "/",
});

const POPULAR = ["steam-profile-checker", "vac-ban-checker", "steamid-finder", "cs2-crosshair-generator", "cs2-sensitivity-converter", "cs2-console-commands", "status", "cs2-economy-calculator"];

const FAQ = [
  { q: "Is CS2Police a report bot?", a: "No. CS2Police never submits reports. It helps you verify the right Steam profile and organise the details, then shows you how to submit the report yourself through Counter-Strike 2 or Steam. Automated or mass reporting breaks Steam’s rules and we do not offer it." },
  { q: "Will reporting through CS2Police get a cheater banned?", a: "We cannot promise that, and nobody honestly can. Only Valve decides whether to ban an account, and it does not share the outcome of individual reports with third parties." },
  { q: "Is CS2Police affiliated with Valve, Steam or the police?", a: "No. It is an independent community service. The name is a nod to fair play, not a claim of authority." },
  { q: "Do I need to sign in?", a: "No. Profile checks, report preparation and every calculator work without an account. Signing in with Steam is only needed to save private cases, use the ban-change watchlist or buy the optional Enhanced Report." },
  { q: "What do you get when I sign in with Steam?", a: "Only your public SteamID, confirmed through Steam’s official sign-in. We never see or ask for your password, Steam Guard codes or session cookies." },
  { q: "Where does the data come from?", a: "Profile and ban information comes from the official Steam Web API and is shown with the time it was fetched. If Steam does not respond, we say the data is unavailable instead of guessing." },
];

const nf = new Intl.NumberFormat("en-US");

export default async function Home() {
  const [players, news] = await Promise.all([playerCount().catch(() => null), publishedNews(3)]);
  const popular = POPULAR.map(getTool).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
  const guides = GUIDES.slice(0, 6);
  return (
    <>
      {/* HERO — reporting stays above the fold */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="grid-bg absolute inset-0" aria-hidden="true" />
        <div className="scanline" aria-hidden="true" />
        <div className="container-x relative grid items-center gap-10 py-10 md:py-16 lg:grid-cols-[1.25fr_.75fr]">
          <div>
            <p className="eyebrow rise">Play fair. Fight cheaters.</p>
            <h1 className="rise rise-2 mt-3 text-[2.5rem] font-bold leading-[1.02] sm:text-6xl lg:text-[4.4rem]">
              Report a<br /><span className="text-blue">CS2 cheater.</span>
            </h1>
            <p className="rise rise-3 mt-5 max-w-xl text-lg leading-relaxed text-[#cdd8ea]">
              Paste a Steam profile or SteamID. Check VAC and game bans, then file the report.
            </p>
            <div className="rise rise-3 mt-6 max-w-2xl"><HeroForm /></div>
            <nav className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Popular searches">
              <Link className="text-blue-2 underline underline-offset-4" href="/report-now">Report a CS2 player</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/vac-ban-checker">CS2 VAC ban checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/steam-profile-checker">Steam profile checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/guides/how-to-report-a-cheater-in-cs2">How to report a cheater in CS2</Link>
            </nav>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-mute">
              {["No automated reporting", "No ban promises", "No Steam password — ever", "Private case files"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rotate-45 bg-blue" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="relative hidden justify-center lg:flex" aria-hidden="true">
            <div className="absolute inset-0 m-auto h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(66,141,255,.28),transparent_65%)]" />
            <Mark size={300} className="relative drop-shadow-[0_20px_60px_rgba(66,141,255,.35)]" />
          </div>
        </div>
      </section>

      {/* Giveaway promotion: renders nothing unless a giveaway is open for entries */}
      <GiveawayHomeSection />

      {/* Real numbers only */}
      <section className="border-b border-line bg-ink-2" aria-label="Live figures">
        <div className="container-x grid grid-cols-2 gap-px py-0 md:grid-cols-4">
          {[
            { k: "CS2 players online now", v: players ? nf.format(players.value) : "Unavailable", s: players ? "Steam Web API, refreshed every 5 min" : "Steam did not return a count", href: "/cs2-player-count" },
            { k: "Working free tools", v: String(LIVE_TOOLS.length), s: "Each with tests and sources", href: "/tools" },
            { k: "Console commands documented", v: String(COMMANDS.length), s: "Verified for CS2", href: "/commands" },
            { k: "Maps with callouts", v: String(MAPS.length), s: "Original schematics", href: "/maps" },
          ].map((x) => (
            <Link key={x.k} href={x.href} className="group px-2 py-5 md:px-4">
              <p className="mono text-2xl font-bold text-silver group-hover:text-blue-2 md:text-3xl">{x.v}</p>
              <p className="mt-1 text-sm font-semibold text-mute">{x.k}</p>
              <p className="text-xs text-dim">{x.s}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="container-x">
        <section className="pt-16" aria-labelledby="popular-h">
          <SectionHead eyebrow="Popular utilities" title="Tools players use every day" lead="Every tool is free, works without an account, and states its formula or data source." action={<Link href="/tools" className="btn btn-ghost">All {LIVE_TOOLS.length} tools</Link>} />
          <h2 id="popular-h" className="sr-only">Popular utilities</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{popular.map((t) => <ToolCard key={t.slug} t={t} />)}</div>
        </section>

        <section className="pt-20" aria-labelledby="how-h">
          <SectionHead eyebrow="How it works" title="From suspicion to a proper report in three steps" />
          <h2 id="how-h" className="sr-only">How it works</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              ["01", "Verify the account", "Paste a profile link or SteamID. We confirm the account through the official Steam Web API and show its public ban record with a timestamp."],
              ["02", "Organise what happened", "Pick the category CS2 itself uses, add the map, date and rounds. You get a private case file with an ID — never a public accusation page."],
              ["03", "Submit it yourself", "Follow the official steps in-game or on the Steam profile. Valve decides what happens next; we don’t pretend otherwise."],
            ].map(([n, t, d]) => (
              <li key={n} className="panel relative overflow-hidden p-6">
                <span className="mono absolute -right-2 -top-4 text-[5.5rem] font-bold leading-none text-[rgba(66,141,255,.1)]" aria-hidden="true">{n}</span>
                <p className="eyebrow">Step {n}</p>
                <h3 className="mt-2 text-xl font-bold">{t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-mute">Curious why we don’t offer “automatic” reporting? Read <Link className="text-blue-2 underline underline-offset-4" href="/cs2-report-bot">the truth about CS2 report bots</Link>.</p>
        </section>

        {guides.length > 0 && (
          <section className="pt-20" aria-labelledby="guides-h">
            <SectionHead eyebrow="Guides" title="Fix it, tune it, understand it" action={<Link href="/guides" className="btn btn-ghost">All guides</Link>} />
            <h2 id="guides-h" className="sr-only">Guides</h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => (
                <Link key={g.slug} href={`/guides/${g.slug}`} className="panel panel-hover p-5">
                  <span className="display block text-lg font-semibold">{g.title}</span>
                  <span className="mt-1 block text-sm text-mute">{g.description}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="pt-20" aria-labelledby="news-h">
          <SectionHead eyebrow="News" title="CS2 updates, explained" action={<Link href="/news" className="btn btn-ghost">All news</Link>} />
          <h2 id="news-h" className="sr-only">News</h2>
          {news.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-3">
              {news.map((n) => (
                <Link key={n.id} href={`/news/${n.slug}`} className="panel panel-hover p-5">
                  <time className="mono text-xs text-dim" dateTime={(n.publishedAt ?? n.createdAt).toISOString()}>{(n.publishedAt ?? n.createdAt).toISOString().slice(0, 10)}</time>
                  <span className="display mt-1 block text-lg font-semibold">{n.title}</span>
                  <span className="mt-1 block text-sm text-mute">{n.description}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="panel p-5 text-mute">No reviewed articles have been published yet. Official patch notes are tracked in the <Link className="text-blue-2 underline underline-offset-4" href="/patch-tracker">patch tracker</Link> as soon as Valve posts them.</p>
          )}
        </section>

        <section className="pt-20" aria-labelledby="faq-h">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">FAQ</p>
              <h2 id="faq-h" className="mt-2 text-2xl font-bold md:text-3xl">Straight answers</h2>
              <p className="mt-3 text-mute">We would rather lose a click than mislead you about what reporting can do.</p>
            </div>
            <div>
              {FAQ.map((f) => (
                <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>
              ))}
            </div>
          </div>
        </section>
      </div>

      <JsonLd data={organizationLd()} />
      <JsonLd data={websiteLd()} />
      <JsonLd data={faqLd(FAQ)} />
    </>
  );
}
