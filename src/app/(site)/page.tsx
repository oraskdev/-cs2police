import Link from "next/link";
import { pageMeta, organizationLd, websiteLd, faqLd, SITE_NAME, TAGLINE } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { HeroForm } from "@/components/HeroForm";
import { ToolCard } from "@/components/ToolCard";
import { SectionHead } from "@/components/ui";
import { HomeReward } from "@/components/name-rewards/HomeReward";
import { LIVE_TOOLS, getTool } from "@/tools/registry";
import { playerCount } from "@/lib/metrics";
import { publishedNews } from "@/lib/content";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { BanCounter } from "@/components/BanCounter";
import { GiveawayHomeSection } from "@/components/giveaway/HomeSection";
import { withAlternates } from "@/lib/i18n-seo";

export const revalidate = 300;

const META = pageMeta({
  title: `${SITE_NAME} — Free CS2 Report Tool & Steam Profile Checker`,
  absoluteTitle: true,
  ogTitle: "CS2 report tools and Steam name skin rewards",
  description: "Check Steam profiles and VAC bans, prepare a CS2 cheater report, or earn a one-time CS2 skin reward by keeping CS2Police.com in your Steam display name.",
  path: "/",
});

// Reviewed translations join the hreflang cluster (spec section 30); unchanged while none are reviewed.
export const generateMetadata = () => withAlternates(META, "/");

const POPULAR = ["steam-profile-checker", "vac-ban-checker", "steamid-finder", "cs2-crosshair-generator", "cs2-sensitivity-converter", "cs2-console-commands", "status", "cs2-economy-calculator"];

const FAQ = [
  { q: "Is CS2Police a report bot?", a: "Report Now files one report. Mass Report ($2.99) is the stronger option: twenty reports on the same player, a saved case on your account, and a 90-day follow-up. If a public Steam ban appears in that window, we notify you. Do not report someone unless you believe they broke the rules, and do not mass-report friends as a joke." },
  { q: "Why is a mass report the best way to punish a cheater?", a: "One report is a single note. A mass report repeats the same case twenty times, five at a time, so the report is harder to ignore. It also saves the case and watches the account for 90 days. You get a notification if a ban shows up on the public Steam record. Only Valve issues the ban." },
  { q: "Will I be told if they get banned?", a: "Yes, on a paid mass report. We re-check the public ban record for 90 days and notify you if a VAC ban, game ban or community ban appears. A single free report does not include that follow-up." },
  { q: "How do Steam name rewards work?", a: "Enroll with CS2Police.com in your Steam display name. CS2Police checks your name automatically, even when the game is closed. Each verified hour earns $0.01 in skin credit. After 168 verified hours, you can redeem $1.68 in credit for a CS2 skin sent through Steam. Each Steam account can earn this reward once. A confirmed missing tag resets unfinished progress." },
  { q: "Is CS2Police affiliated with Valve, Steam or the police?", a: "No. It is an independent community service. The name is a nod to fair play, not a claim of authority." },
  { q: "Do I need to sign in?", a: "No. Profile checks, report preparation and every calculator work without an account. Signing in with Steam is only needed to enroll in Steam name rewards, save private cases, use the ban-change watchlist or buy the optional Enhanced Report." },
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
        <div className="container-x relative grid gap-x-10 gap-y-5 py-10 md:py-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.85fr)] lg:items-center">
          <div>
            <p className="eyebrow rise">Play fair. Fight cheaters.</p>
            <h1 className="rise rise-2 mt-3 text-[2.5rem] font-bold leading-[1.02] sm:text-6xl lg:text-[4.4rem]">
              Report a<br /><span className="text-blue">CS2 cheater.</span>
            </h1>
            <p className="rise rise-3 mt-5 max-w-xl text-lg leading-relaxed text-[#cdd8ea]">
              Paste a Steam profile or SteamID. Check VAC and game bans, then file the report.
            </p>
            <div className="rise rise-3 mt-6 max-w-2xl"><HeroForm showRewardLink /></div>
          </div>
          <HomeReward />
          <div className="lg:col-start-1">
            <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Popular searches">
              <Link className="text-blue-2 underline underline-offset-4" href="/report-now">CS2 report tool</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/cs2-report-bot">CS2 report bots explained</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/vac-ban-checker">CS2 VAC ban checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/steam-profile-checker">Steam profile checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/guides/how-to-report-a-cheater-in-cs2">How to report a cheater in CS2</Link>
            </nav>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-mute">
              {["Case saved on mass report", "90-day ban follow-up", "No Steam password — ever", "Don’t report friends for a joke"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rotate-45 bg-blue" />{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Giveaway promotion: renders nothing unless a giveaway is open for entries */}
      <GiveawayHomeSection />

      {/* Real numbers only */}
      <section className="border-b border-line bg-ink-2" aria-label="Live figures">
        <div className="container-x grid grid-cols-2 gap-px py-0 md:grid-cols-3 xl:grid-cols-5">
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
          <BanCounter compact />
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
              ["01", "Verify the account", "Paste a profile link or SteamID. We confirm the account through the official Steam Web API and show its public ban record."],
              ["02", "File the report", "Report Now sends one report. Mass Report is the stronger option: twenty reports on the same player, five at a time, for $2.99."],
              ["03", "We follow the ban", "A paid mass report saves the case to your account. We watch the public ban record for 90 days and notify you if a ban appears."],
            ].map(([n, t, d]) => (
              <li key={n} className="panel relative overflow-hidden p-6">
                <span className="mono absolute -right-2 -top-4 text-[5.5rem] font-bold leading-none text-[rgba(66,141,255,.1)]" aria-hidden="true">{n}</span>
                <p className="eyebrow">Step {n}</p>
                <h3 className="mt-2 text-xl font-bold">{t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-mute">Mass Report is the option to use when you want the case saved and a 90-day ban follow-up. <Link className="text-blue-2 underline underline-offset-4" href="/report-now">Open the report page</Link>.</p>
        </section>

        <section className="pt-20" aria-labelledby="mass-h">
          <SectionHead eyebrow="Mass Report" title="The best option when a cheater needs to be punished" lead="One report is a single note. A mass report repeats it, saves the case, and stays on the account until a ban shows up or 90 days pass." />
          <h2 id="mass-h" className="sr-only">Why mass report</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ["Twenty reports, not one", "Mass Report files the same player twenty times, five at a time, so the case is not a one-off."],
              ["The case stays on your account", "Player, SteamID and reason are saved when you start the mass report. You can come back to it."],
              ["90-day ban follow-up", "After payment we re-check the public Steam ban record for 90 days and notify you if a VAC, game or community ban appears."],
            ].map(([t, d]) => (
              <div key={t} className="panel p-6">
                <h3 className="text-xl font-bold">{t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-5"><Link href="/report-now" className="btn btn-primary">Mass report a player</Link></p>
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
              <p className="mt-3 text-mute">One report records what you saw. A mass report is how you push a cheater harder and get told if a ban lands.</p>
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
