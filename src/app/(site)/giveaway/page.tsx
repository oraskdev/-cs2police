import { DrawCalendar, artFor } from "@/components/giveaway/DrawCalendar";
import { drawQuery } from "@/lib/giveaway-calendar";
import { notFound } from "next/navigation";
type DrawParams = { searchParams: Promise<{ draw?: string | string[] }> };
import { cache } from "react";
import { SaveSite } from "@/components/favorites/SaveSite";
import { withAlternates } from "@/lib/i18n-seo";
import Link from "next/link";
import type { Metadata } from "next";
import { abs, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { publicGiveaway, type PublicGiveaway } from "@/lib/giveaway";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { Countdown } from "@/components/giveaway/Countdown";
import { EntryPanel } from "@/components/giveaway/EntryPanel";
import { fmtEnd } from "@/components/giveaway/HomeSection";
import { Snowflakes, isSeasonal } from "@/components/giveaway/Seasonal";

const PATH = "/giveaway";
export const dynamic = "force-dynamic";

const load = cache(publicGiveaway);

export async function generateMetadata({ searchParams }: DrawParams): Promise<Metadata> {
  const { draw } = await searchParams;
  const g = await load(typeof draw === "string" ? draw : undefined);
  const meta = await withAlternates(pageMeta({
    title: g ? (/giveaway/i.test(g.title) ? g.title : `${g.title}: Free CS2 Giveaway`) : "CS2Police Giveaway",
    description: g
      ? `Free CS2Police giveaway: ${g.winnersCount} winners, drawn at random. Enter with Steam and email. Trade link optional. No purchase needed. Ends ${fmtEnd(g.endsAt)}.`
      : "CS2Police giveaways: free to enter with a Steam sign-in, winners drawn at random, official rules published. No giveaway is open right now.",
    path: PATH,
  }), PATH);
  const art = g && artFor(g.slug);
  if (art && meta.openGraph && meta.twitter) {
    const url = abs(art.path);
    meta.openGraph.images = [{ url, width: 1024, height: 504, alt: "Knife and gloves prize illustration" }];
    meta.twitter.images = [url];
  }
  return meta;
}

function faq(g: PublicGiveaway) {
  return [
    { q: "When does it end?", a: `Entries close on ${fmtEnd(g.endsAt)}. All times on this page are in UTC. Winners are contacted privately after the draw.` },
    { q: "Is it really free?", a: "Yes. There is nothing to buy and no payment of any kind. Enter with your Steam account and email. Adding your Steam trade link is optional and does not change your odds." },
    { q: "Why do you need my trade link?", a: "The prize is sent as a Steam trade offer, and a trade link is how Steam lets someone send you an offer without being on your friends list. A trade link cannot be used to sign in to your account or to take items: every trade still needs your own confirmation. We never ask for your Steam password, Steam Guard codes or an API key, and winners never have to send us an item." },
    { q: "Where do I find my trade link?", a: "In Steam, open Inventory, then Trade Offers, then “Who can send me trade offers”. The link is under “Third-party sites”. It must be the link of the Steam account you signed in with here; a link that belongs to another account is rejected." },
    ...(g.bonusTickets > 0 ? [{ q: `How do the ${g.bonusTickets} extra tickets work?`, a: `Everyone who enters gets 1 ticket. If your Steam display name contains “${g.bonusNameTag}” (upper or lower case does not matter) you get ${g.bonusTickets} more, ${1 + g.bonusTickets} before daily tickets. Change your name in Steam, then press “Re-check my name” on this page. The name must still contain it when the winners are drawn: names are checked again at the draw, and an entry without it keeps its base and daily tickets.` }] : []),
    { q: "Can I enter again tomorrow?", a: "Yes. Enter once, then sign in each day and click Claim one more entry for a free extra ticket. Each day resets at 00:00 UTC. Daily tickets stay in the draw even if you change your Steam name." },
    { q: "How are winners chosen?", a: `After entries close, ${g.winnersCount} different winners are drawn at random by our server using a cryptographically secure random number generator. Each ticket has the same chance, and one account can win only once.` },
    { q: "How will I know if I won?", a: `We email winners within 7 days of the draw at the address they entered. The winner list stays private. If your trade link is already saved, no reply is needed. Otherwise, add it here or reply with it within 24 hours of our email. If you miss the deadline, we draw a replacement.` },
    { q: "Can I change my details or leave?", a: "Yes. Until entries close you can update your email and trade link on this page. You can withdraw at any time before you win, which deletes your entry together with your email and trade link." },
    { q: "Is this run by Valve or Steam?", a: "No. This giveaway is organised by CS2Police.com alone. It is not sponsored, endorsed or administered by Valve Corporation or Steam." },
  ];
}

export default async function GiveawayPage({ searchParams }: DrawParams) {
  const { draw } = await searchParams;
  if (Array.isArray(draw)) notFound();
  const g = await load(draw);
  if (draw !== undefined && !g) notFound();
  const crumbs = <Crumbs items={[{ name: "Home", href: "/" }, { name: "Giveaway" }]} />;
  const ld = <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Giveaway", path: PATH }])} />;

  if (!g) {
    return (
      <div className="container-x pb-8 pt-6 md:pt-10">
        {crumbs}
        <header className="mt-5 max-w-3xl">
          <p className="eyebrow">Giveaway</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2Police giveaway</h1>
          <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">No giveaway is open right now. When one starts, it is announced here and on the home page.</p>
        </header>
        <p className="mt-6"><Link className="btn btn-ghost" href="/tools">Browse the free tools</Link></p>
        {ld}
      </div>
    );
  }

  const notStarted = g.status === "LIVE" && Date.parse(g.startsAt) > Date.now();
  const FAQ = faq(g);
  const stateBadge = g.status === "DRAWN" ? <span className="badge badge-ok">Winners drawn</span> : g.open ? <span className="badge badge-blue"><span className="live-dot" aria-hidden="true" />Open for entries</span> : notStarted ? <span className="badge">Opens soon</span> : <span className="badge badge-warn">Entries closed</span>;

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      {crumbs}
      <div className="mt-5 grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
        <div className="min-w-0 lg:col-start-1">
          <header data-daily-giveaway={g.open ? g.slug : undefined} className="relative overflow-hidden">
            {isSeasonal(g.title) && <Snowflakes />}
            <p className="flex flex-wrap items-center gap-3"><span className="eyebrow">Giveaway · free to enter</span>{stateBadge}</p>
            <h1 className="mt-3 text-[2.1rem] font-bold leading-[1.05] sm:text-5xl">{g.title}</h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#cdd8ea]">{g.prizeText}</p>
          </header>
          <DrawCalendar slug={g.slug} />
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <EntryPanel key={g.id} slug={g.slug} open={g.open} endsAt={g.endsAt} status={g.status} notStarted={notStarted} bonusNameTag={g.bonusNameTag} bonusTickets={g.bonusTickets} />
          <Notice title="No purchase necessary">Free to enter. One entry per person and Steam account per draw. 18+ or the age of majority where you live. Void where prohibited. See the <Link className="text-blue-2 underline underline-offset-2" href={"/giveaway/rules" + drawQuery(g.slug)}>official rules</Link>.</Notice>
          <p className="text-xs leading-relaxed text-dim">Not sponsored, endorsed or administered by Valve Corporation or Steam.</p>
        </div>

          <div className="panel min-w-0 lg:col-start-1 lg:row-start-2 grid gap-5 p-5 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-dim">{g.open ? "Entries close in" : notStarted ? "Entries open" : "Entry period"}</p>
              <div className="mt-2">{g.open ? <Countdown endsAt={g.endsAt} /> : <p className="mono text-sm font-semibold text-mute">{notStarted ? <time dateTime={g.startsAt}>{fmtEnd(g.startsAt)}</time> : "Entries are closed. Winners will be contacted privately."}</p>}</div>
              <p className="mt-3 text-sm text-mute">{g.open || notStarted ? "Ends" : "Ended"} <time dateTime={g.endsAt}>{fmtEnd(g.endsAt)}</time></p>
            </div>
            <dl className="grid grid-cols-2 gap-3 self-start">
              <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3"><dt className="text-xs font-semibold uppercase tracking-wider text-dim">Winners</dt><dd className="mono mt-1 text-3xl font-bold text-blue">{g.winnersCount}</dd></div>
              {g.participationMilestone > 0 && <div className="rounded-xl border border-line-2 bg-[#0c1524] p-3">
                <dt className="text-xs font-semibold uppercase tracking-wider text-dim">Reported participation</dt>
                <dd className="mono mt-1 text-3xl font-bold text-silver">{g.participationMilestone.toLocaleString("en-US")}+</dd>
                {g.slug === "christmas-gloves" && <dd className="mt-1 text-xs text-dim">Website and social channels</dd>}
              </div>}
            </dl>
          </div>

        <div className="min-w-0 lg:col-start-1">

          {isSeasonal(g.title) && (
            <figure className="mt-5 overflow-hidden rounded-2xl border border-line-2 bg-[#0c1524]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/giveaway/christmas-hero.webp" srcSet="/giveaway/christmas-hero-754.webp 754w, /giveaway/christmas-hero.webp 1507w" sizes="(min-width: 1200px) 1150px, 100vw" width={1507} height={624} alt="CS2Police Christmas Giveaway artwork: win 5 knives and 5 pairs of gloves" className="block h-auto w-full" loading="lazy" />
              <figcaption className="border-t border-line-2 px-4 py-2.5 text-sm text-mute"><strong className="text-silver">Image for illustration only.</strong> The knives and gloves pictured are examples, not the actual prizes. The exact items are chosen by CS2Police and announced with the winners.</figcaption>
            </figure>
          )}
          <div className="mt-5 space-y-3"><SaveSite /><Link className="text-blue-2 underline" href="/supporter#skin-credit">Earn skin credit with your Steam name</Link></div>
          <section className="pt-4" aria-labelledby="gw-how-h">
            <p className="eyebrow">How it works</p>
            <h2 id="gw-how-h" className="mt-2 text-2xl font-bold md:text-3xl">Three steps, no purchase</h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {[
                ["01", "Sign in with Steam", "Sign-in happens on Steam’s own website. We receive only your public SteamID, never your password."],
                ["02", "Enter your email", "Add your trade link now or skip it. If you win without a saved link, send it within 24 hours of our email or lose the prize."],
                ["03", "Claim a daily ticket", "Sign in and click Claim one more entry for an extra ticket every day until closing. Resets at midnight UTC."],
              ].map(([n, t, d]) => (
                <li key={n} className="panel relative overflow-hidden p-5">
                  <span className="mono absolute -right-1 -top-3 text-[4.5rem] font-bold leading-none text-[rgba(66,141,255,.1)]" aria-hidden="true">{n}</span>
                  <p className="eyebrow">Step {n}</p>
                  <h3 className="mt-2 text-lg font-bold">{t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-mute">{d}</p>
                </li>
              ))}
            </ol>
          </section>

          {g.bonusTickets > 0 && (
            <section className="pt-12" aria-labelledby="gw-bonus-h">
              <div className="rounded-2xl border border-[#2f5fae] bg-[linear-gradient(120deg,rgba(66,141,255,.14),rgba(20,34,56,.9))] p-5 md:p-6">
                <p className="eyebrow">Bonus tickets</p>
                <h2 id="gw-bonus-h" className="mt-2 text-2xl font-bold">{g.bonusTickets} extra tickets for your Steam name</h2>
                <p className="mt-3 leading-relaxed text-[#cdd8ea]">Every entry is 1 ticket. If your Steam display name contains <strong className="mono break-all text-silver">{g.bonusNameTag}</strong> you get {g.bonusTickets} more, for {1 + g.bonusTickets} tickets before daily bonuses. Upper or lower case does not matter.</p>
                <ul className="mt-3 grid gap-2 text-sm text-mute">
                  <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-blue" />Change it in Steam: Edit Profile → Profile Name. Then press “Re-check my name” in your entry.</li>
                  <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-blue" />The name must still contain it when the winners are drawn. Names are checked again at the draw; only the name bonus can be lost.</li>
                  <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-blue" />The bonus is optional. You can enter and win without it.</li>
                </ul>
              </div>
            </section>
          )}

          {g.status === "DRAWN" && (
            <section className="pt-12" aria-labelledby="gw-winners-h">
              <p className="eyebrow">Results</p>
              <h2 id="gw-winners-h" className="mt-2 text-2xl font-bold md:text-3xl">Winners</h2>
              <p className="mt-3 text-sm text-mute">Drawn {g.drawnAt ? <time dateTime={g.drawnAt}>{fmtEnd(g.drawnAt)}</time> : null}. Winners are contacted by email. Winners without a saved trade link have 24 hours from our email to provide it or a replacement is drawn.</p>
            </section>
          )}

          {g.rulesExtra && (
            <section className="pt-12" aria-labelledby="gw-extra-h">
              <h2 id="gw-extra-h" className="text-xl font-bold">Additional terms for this giveaway</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-[#cdd8ea]">{g.rulesExtra}</p>
            </section>
          )}
        </div>
      </div>

      <section className="pt-16" aria-labelledby="gw-faq-h">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <p className="eyebrow">FAQ</p>
            <h2 id="gw-faq-h" className="mt-2 text-2xl font-bold md:text-3xl">Giveaway questions</h2>
            <p className="mt-3 text-mute">The full terms are in the <Link className="text-blue-2 underline underline-offset-4" href={"/giveaway/rules" + drawQuery(g.slug)}>official rules</Link>.</p>
          </div>
          <div>{FAQ.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><div className="faq-a">{f.a}</div></details>)}</div>
        </div>
      </section>

      {ld}
      <JsonLd data={faqLd(FAQ)} />
    </div>
  );
}
