import { PrizeArt } from "./DrawCalendar";
import Link from "next/link";
import { promoGiveaway } from "./GiveawayBar";
import { Countdown } from "./Countdown";
import { Snowflakes, isSeasonal } from "./Seasonal";

export const fmtEnd = (iso: string) => `${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}, ${iso.slice(11, 16)} UTC`;

/** Homepage promotion, rendered only while a giveaway is open for entries. Every figure comes from the giveaway record. */
export async function GiveawayHomeSection() {
  const g = await promoGiveaway();
  if (!g) return null;
  return (
    <section aria-labelledby="gw-home-h" className="relative overflow-hidden border-b border-[#2f5fae] bg-[linear-gradient(120deg,#0d1a2e_0%,#142c50_55%,#0d1a2e_100%)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(66,141,255,.3),transparent_65%)]" />
      {isSeasonal(g.title) && <Snowflakes />}
      <div className="container-x relative grid items-center gap-8 py-10 md:py-12 lg:grid-cols-[1.35fr_.65fr]">
        <div className="min-w-0">
          <p className="eyebrow">Free to enter · no purchase necessary</p>
          <h2 id="gw-home-h" className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">{g.title}</h2>
          <p className="mt-3 max-w-xl leading-relaxed text-[#cdd8ea]">{g.prizeText}</p>
          <ul className="mt-4 grid gap-2 text-sm text-mute">
            <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-blue" />Enter free with Steam and email. Your trade link is optional.</li>
            {g.bonusTickets > 0 && <li className="flex gap-2"><span aria-hidden="true" className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-blue" /><span>Put <strong className="text-silver">{g.bonusNameTag}</strong> in your Steam name for {g.bonusTickets} extra tickets.</span></li>}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/giveaway#enter" className="btn btn-primary">Enter the giveaway</Link>
            <Link href="/supporter" className="btn btn-ghost">See Steam name perks</Link>
            <Link href="/giveaway/rules" className="btn btn-ghost">Official rules</Link>
          </div>
        </div>
        <div className="panel min-w-0 space-y-4 p-5">
          <PrizeArt slug={g.slug} />
          <p className="flex items-baseline gap-3"><span className="mono text-5xl font-bold leading-none text-blue">{g.winnersCount}</span><span className="display text-lg font-semibold text-silver">{g.winnersCount === 1 ? "winner" : "winners"}</span></p>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-dim">Entries close in</p>
          <div className="mt-2"><Countdown endsAt={g.endsAt} compact /></div>
          <p className="mt-3 text-sm text-mute">Ends <time dateTime={g.endsAt}>{fmtEnd(g.endsAt)}</time></p>
        </div>
      </div>
    </section>
  );
}
