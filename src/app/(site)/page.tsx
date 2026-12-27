import { HomeCoverage } from "@/components/HomeCoverage";
import Link from "next/link";
import { pageMeta, organizationLd, websiteLd, faqLd, SITE_NAME, TAGLINE } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { HeroForm } from "@/components/HeroForm";
import { ToolCard } from "@/components/ToolCard";
import { SectionHead } from "@/components/ui";
import { HomeReward } from "@/components/name-rewards/HomeReward";
import { visibleTools } from "@/lib/visible-tools";
import { homePlayerCount } from "@/lib/metrics";
import { GUIDES } from "@/content/guides";
import { COMMANDS } from "@/content/commands";
import { MAPS } from "@/content/maps";
import { GiveawayHomeSection } from "@/components/giveaway/HomeSection";
import { withAlternates } from "@/lib/i18n-seo";

export const revalidate = 300;

export async function generateMetadata() {
  const count = (await visibleTools()).length;
  return withAlternates(pageMeta({
    title: `${SITE_NAME} — CS2 Report Tool, Free Tools & Steam Checks`,
    absoluteTitle: true,
    ogTitle: "CS2 report tools and Steam name skin rewards",
    description: `Use ${count} free CS2 tools to check Steam profiles and VAC bans or prepare a cheater report. Earn recurring skin rewards with CS2Police.com in your Steam name.`,
    path: "/",
  }), "/");
}

const POPULAR = ["steam-profile-checker", "vac-ban-checker", "steamid-finder", "cs2-crosshair-generator", "cs2-sensitivity-converter", "cs2-console-commands", "status", "cs2-economy-calculator"];

const RANK_TOOLS = ["cs2-map-rank-checker", "cs2-premier-rating-checker", "cs2-wingman-rank-checker", "cs2-win-rate-checker", "cs2-aim-stats-checker", "cs2-player-rank-compare"];

const FAQ = [
  { q: "Is CS2Police a report bot?", a: "No. CS2Police helps you prepare a private draft. You submit it yourself on Steam or in CS2. We never send reports or promise bans." },
  { q: "Can a CS2 mass report guarantee a ban?", a: "No. Only Valve can issue a VAC ban. Report counts alone do not prove misconduct, and a later public ban does not establish which report led to it." },
  { q: "Will I be told if they get banned?", a: "Enhanced Report tracks changes to the public Steam ban record. Check your dashboard for updates. Email requires a verified address and enabled alerts. A change does not prove which game or report caused it." },
  { q: "How do Steam name rewards work?", a: "Enroll with CS2Police.com in your Steam display name. CS2Police checks your name automatically, even when the game is closed. Each verified hour earns $0.01 in skin credit. After 168 verified hours, you can redeem $1.68 in credit for a CS2 skin sent through Steam. Keep the tag to start earning toward the next reward after each completed cycle. A confirmed missing tag resets unfinished progress." },
  { q: "Is CS2Police affiliated with Valve, Steam or the police?", a: "No. It is an independent community service. The name is a nod to fair play, not a claim of authority." },
  { q: "Do I need to sign in?", a: "No. Profile checks, report preparation and every calculator work without an account. Signing in with Steam is only needed to enroll in Steam name rewards, save private cases, use the ban-change watchlist or buy the optional Enhanced Report." },
  { q: "What do you get when I sign in with Steam?", a: "Only your public SteamID, confirmed through Steam’s official sign-in. We never see or ask for your password, Steam Guard codes or session cookies." },
  { q: "Where does the data come from?", a: "Profile and ban information comes from the official Steam Web API and is shown with the time it was fetched. If Steam does not respond, we say the data is unavailable instead of guessing." },
];

const nf = new Intl.NumberFormat("en-US");

export default async function Home() {
  const [tools, players] = await Promise.all([visibleTools(), homePlayerCount().catch(() => null)]);
  const rankTools = RANK_TOOLS.map((slug) => tools.find((t) => t.slug === slug)).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
  const popular = POPULAR.map((slug) => tools.find((t) => t.slug === slug)).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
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
              Paste a Steam profile or SteamID. Check VAC and game bans, then submit your own report in Steam or CS2.
            </p>
            <div className="rise rise-3 mt-6 max-w-2xl"><HeroForm /></div>
          </div>
          <HomeReward />
          <div className="lg:col-start-1">
            <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Popular searches">
              <Link className="text-blue-2 underline underline-offset-4" href="/cs2-cheat-checker">Free CS2 demo cheat checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/report-now">CS2 report tool</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/chrome-extension">Free Chrome report helper</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/cs2-report-bot">CS2 report bots explained</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/vac-ban-checker">CS2 VAC ban checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/steam-profile-checker">Steam profile checker</Link>
              <Link className="text-blue-2 underline underline-offset-4" href="/guides/how-to-report-a-cheater-in-cs2">How to report a cheater in CS2</Link>
            </nav>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-mute">
              {["Free private drafts", "Optional ban monitoring", "No Steam password — ever", "Don’t report friends for a joke"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block h-1.5 w-1.5 rotate-45 bg-blue" />{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Giveaway promotion: renders nothing unless a giveaway is open for entries */}
      <GiveawayHomeSection />
      <HomeCoverage />

      {/* Real numbers only */}
      <section className="border-b border-line bg-ink-2" aria-label="Live figures">
        <div className="container-x grid grid-cols-2 gap-px py-0 md:grid-cols-4">
          {[
            { k: "CS2 players online now", v: players ? nf.format(players.value) : "Unavailable", s: players ? <time dateTime={players.ts}>Steam Web API · {players.ts.slice(11, 16)} UTC</time> : "Steam did not return a count", href: "/cs2-player-count" },
            { k: "Working free tools", v: String(tools.length), s: "Each with tests and sources", href: "/tools" },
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
          <SectionHead eyebrow="Popular utilities" title="Tools players use every day" lead="Every tool is free, works without an account, and states its formula or data source." action={<Link href="/tools" className="btn btn-ghost">All {tools.length} tools</Link>} />
          <h2 id="popular-h" className="sr-only">Popular utilities</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{popular.map((t) => <ToolCard key={t.slug} t={t} />)}</div>
        </section>

        {rankTools.length > 0 && (
          <section className="pt-16" aria-labelledby="ranks-h">
            <SectionHead eyebrow="Rank & stats checks" title="Look up any player’s CS2 ranks" lead="Paste a Steam profile to see the rank on every map, Premier rating, Wingman rank, win rate and aim stats, or compare two players. Ranks come from public Leetify profiles; players without one show no data." action={<Link href="/cs2-map-rank-checker" className="btn btn-ghost">Check map ranks</Link>} />
            <h2 id="ranks-h" className="sr-only">Rank and stats checks</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rankTools.map((t) => <ToolCard key={t.slug} t={t} />)}</div>
          </section>
        )}

        <section className="pt-20" aria-labelledby="how-h">
          <SectionHead eyebrow="How it works" title="From suspicion to a proper report in three steps" />
          <h2 id="how-h" className="sr-only">How it works</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              ["01", "Verify the account", "Paste a profile link or SteamID. We confirm the account through the official Steam Web API and show its public ban record."],
              ["02", "Prepare your draft", "Choose a category and record what you saw, including the map and round."],
              ["03", "Submit it yourself", "Use the scoreboard in CS2 or open the player’s Steam profile and choose Report Player."],
            ].map(([n, t, d]) => (
              <li key={n} className="panel relative overflow-hidden p-6">
                <span className="mono absolute -right-2 -top-4 text-[5.5rem] font-bold leading-none text-[rgba(66,141,255,.1)]" aria-hidden="true">{n}</span>
                <p className="eyebrow">Step {n}</p>
                <h3 className="mt-2 text-xl font-bold">{t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-mute">Save a private case for free when signed in. Enhanced Report adds a downloadable summary and monitoring of public Steam ban records. <Link className="text-blue-2 underline underline-offset-4" href="/report-now">Open the report page</Link>.</p>
        </section>

        <section className="pt-20" aria-labelledby="mass-h">
          <SectionHead eyebrow="Enhanced Report" title="What does Enhanced Report include?" lead="The optional upgrade helps document a case. Only Valve can issue a VAC ban." />
          <h2 id="mass-h" className="sr-only">Enhanced Report benefits</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ["Private case summary", "Download the profile details and the evidence you chose to save."],
              ["The case stays on your account", "Saving the case is free. You can return to it from your dashboard."],
              ["Public ban monitoring", "Enhanced Report tracks changes to the public Steam ban record. Check your dashboard for updates. Email requires a verified address and enabled alerts. A change does not prove which game or report caused it."],
            ].map(([t, d]) => (
              <div key={t} className="panel p-6">
                <h3 className="text-xl font-bold">{t}</h3>
                <p className="mt-2 leading-relaxed text-mute">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-5"><Link href="/report-now" className="btn btn-primary">Prepare a free report</Link></p>
        </section>

        {guides.length > 0 && (
          <section className="pt-20" aria-labelledby="guides-h">
            <SectionHead eyebrow="Guides" title="Fix it, tune it, understand it" action={<Link href="/guides" className="btn btn-ghost">All guides</Link>} />
            <nav aria-label="CS2 troubleshooting" className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-blue-2">
              <Link className="underline underline-offset-4" href="/guides/nvidia-reflex-and-amd-anti-lag-in-cs2">Test Reflex and Boost</Link>
              <Link className="underline underline-offset-4" href="/guides/best-cs2-settings-for-fps">Compare FPS settings</Link>
              <Link className="underline underline-offset-4" href="/guides/vac-ban-vs-game-ban">VAC ban or game ban?</Link>
              <Link className="underline underline-offset-4" href="/cs2-crosshair-generator">Build a crosshair</Link>
            </nav>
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

        <section className="pt-20" aria-labelledby="faq-h">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">FAQ</p>
              <h2 id="faq-h" className="mt-2 text-2xl font-bold md:text-3xl">Straight answers</h2>
              <p className="mt-3 text-mute">CS2Police helps you prepare a private draft. You submit it yourself on Steam or in CS2. We never send reports or promise bans.</p>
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
