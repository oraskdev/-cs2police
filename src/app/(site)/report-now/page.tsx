import Link from "next/link";
import { pageMeta, breadcrumbLd, faqLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { flag, getSetting } from "@/lib/settings";
import { REPORT_EN } from "@/i18n/sources/home";
import { ReportFlow } from "@/components/ReportFlow";
import words from "@/i18n/reporting.json";
import { withAlternates } from "@/lib/i18n-seo";

const PATH = "/report-now";
const TITLE = "Free CS2 Report Tool — Counter-Strike 2 Reporting";
const DESC = "Free CS2 report preparation tool: check a Steam profile or SteamID, choose a category, and learn how to report suspected cheating or griefing in Steam.";
export const revalidate = 15;
export const generateMetadata = () => withAlternates(pageMeta({ title: TITLE, description: DESC, path: PATH }), PATH);

export default async function Page() {
  const c = REPORT_EN;
  const w = words.en;
  const [enabled, price, days] = await Promise.all([flag("flag.premium_checkout"), getSetting("price.enhanced_report_cents"), getSetting("premium.monitoring_days")]);
  const offer = enabled ? `USD ${(price / 100).toFixed(2)} · ${days} ${w.days}` : null;
  const [before, mid] = c.faqIntro.split("{guide}");
  const [between, after] = (mid ?? "").split("{bots}");
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: c.crumb }]} />
      <header className="mt-5">
        <p className="eyebrow">{c.eyebrow}</p>
        <h1 className="mt-2 text-4xl font-bold leading-tight md:text-6xl">{c.h1}</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-[#cdd8ea]">{c.lead}</p>
      </header>

      <p className="mt-4">Have a match replay? <Link href="/cs2-cheat-checker" className="text-blue-2 underline">Check your demo for free</Link> or <Link href="/chrome-extension" className="text-blue-2 underline">install the Chrome report helper</Link>.</p>

      <ReportFlow c={c} w={w} offer={offer} />

      <section className="panel mt-6 space-y-3 p-5" aria-labelledby="report-example">
        <h2 id="report-example" className="text-xl font-bold">What to put in a CS2 cheating report</h2>
        <p>Match the Steam profile to the scoreboard first. A display name alone can identify the wrong player. Give the map, round, time and what you saw from the player’s perspective.</p>
        <blockquote className="border-l-2 border-blue-2 pl-4 text-mute">Example · Mirage, round 12, 34 seconds after the round began. The player fired through the smoke at the A ramp exit twice. A teammate had just fired toward the same spot.</blockquote>
        <p>Include context that could explain the play. Leave out private details and guesses about software. <Link className="text-blue-2 underline" href="/cs2-cheat-checker#download-demo">Find the match replay</Link> if you need to check the timing.</p>
      </section>

      <section className="mt-8" aria-labelledby="rp-step3">
        <h2 id="rp-step3" className="text-xl font-bold">{c.step3}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <h3 className="font-semibold text-silver">{c.inGameTitle}</h3>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-mute">{c.inGame.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
          <div className="panel p-5">
            <h3 className="font-semibold text-silver">{c.profileTitle}</h3>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-mute">{c.profile.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
        </div>
        <p className="mt-4 text-sm text-mute">{c.honesty}</p>
      </section>

      <section className="panel mt-8 p-5" aria-labelledby="rp-mass">
        <h2 id="rp-mass" className="text-xl font-bold">{c.massTitle}</h2>
        <p className="mt-2 text-sm text-mute">{c.massBody}</p>
        <p className="mt-2 text-sm text-mute">{w.alert}</p>
        {offer && <p className="mt-3 font-semibold">{offer}</p>}
      </section>

      <section className="mt-12 max-w-3xl" aria-labelledby="reporting-faq">
        <h2 id="reporting-faq" className="text-2xl font-bold">{c.faqTitle}</h2>
        <p className="mt-3 text-sm leading-relaxed text-mute">
          {before}<Link href={"/guides/how-to-report-a-cheater-in-cs2"} className="text-blue-2 underline">{c.faqGuideLink}</Link>{between}<Link href="/cs2-report-bot" hrefLang="en" className="text-blue-2 underline">{c.faqBotsLink}</Link>{after}
        </p>
        <div className="mt-5">{c.faq.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
      </section>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: c.h1, path: PATH }])} />
      <JsonLd data={{ ...faqLd(c.faq), inLanguage: "en" }} />
    </div>
  );
}
