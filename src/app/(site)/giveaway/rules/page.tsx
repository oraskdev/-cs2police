import { drawQuery } from "@/lib/giveaway-calendar";
import { notFound } from "next/navigation";
/*
 * LEGAL REVIEW REQUIRED.
 * These official rules were written in plain English by the development team and have NOT been reviewed by a
 * lawyer. Prize-promotion law differs by country and state (registration, bonding, tax reporting, age limits,
 * "void where prohibited" lists, consumer and data-protection duties). Have the rules reviewed, and the organiser's
 * legal name and contact address added, before relying on them.
 */
import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CONTACT_RETENTION_DAYS, WINNER_RESPONSE_DAYS, publicGiveaway } from "@/lib/giveaway";
import { fmtEnd } from "@/components/giveaway/HomeSection";
import { DocPage } from "../../privacy/doc";

export const dynamic = "force-dynamic";
const PATH = "/giveaway/rules";

export const metadata: Metadata = pageMeta({
  title: "Giveaway Official Rules",
  description: "Official rules of the CS2Police.com giveaway: no purchase necessary, eligibility, entry period, tickets and name bonus, random draw, prize delivery, data use.",
  path: PATH,
});

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ draw?: string | string[] }> }) {
  const { draw } = await searchParams;
  if (Array.isArray(draw)) notFound();
  const g = await publicGiveaway(draw);
  if (draw !== undefined && !g) notFound();
  const page = g ? "/giveaway" + drawQuery(g.slug) : "/giveaway";
  const tag = g?.bonusNameTag ?? "CS2Police.com";
  const bonus = g?.bonusTickets ?? 5;
  return (
    <DocPage path={PATH} crumb="Giveaway rules" eyebrow="Giveaway" h1="Giveaway official rules"
      lead={<p>The rules for the CS2Police.com giveaway, in plain English. Entering is free. By entering you agree to these rules. <Link className="text-blue-2 underline underline-offset-4" href={page}>Back to the giveaway</Link>.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">1. Organiser</h2>
        <p>The giveaway is organised by CS2Police.com (“CS2Police”, “we”, “us”), an independent community website. You can reach us through the <Link href="/contact">contact form</Link>.</p>
        <p><strong>This giveaway is not sponsored, endorsed or administered by, or associated with, Valve Corporation or Steam.</strong> Counter-Strike and Steam are trademarks of Valve Corporation. Questions about the giveaway go to CS2Police, not to Valve.</p>

        <h2>2. No purchase necessary</h2>
        <p>Entry is free. There is nothing to buy and no payment of any kind, and buying anything does not improve your chances. You never have to send us an item, money or a deposit, either to enter or to receive a prize.</p>

        <h2>3. Who can enter</h2>
        <ul>
          <li>You must be at least 18 years old, or the age of majority where you live if that is higher.</li>
          <li>Entering must be lawful where you live. The giveaway is <strong>void where prohibited or restricted by law</strong>. It is your responsibility to check.</li>
          <li>You need your own Steam account that is able to receive trade offers, and a working email address.</li>
          <li>CS2Police staff and their immediate family or household members cannot enter.</li>
          <li>Accounts that are suspended or restricted on CS2Police cannot enter.</li>
        </ul>

        <h2>4. Entry period</h2>
        <p>Three separate draws run each month. Their usual opening dates are the first, eleventh and twenty-first at 00:00 UTC. The final round runs through the end of the month. The original January 2027 draw stays open alongside the shorter January rounds until its published deadline. Each draw has its own entries, daily tickets and two prizes. Tickets never transfer between draws.</p>
        {g ? (
          <p>The giveaway “{g.title}” accepts entries from <time dateTime={g.startsAt}>{fmtEnd(g.startsAt)}</time> until <time dateTime={g.endsAt}>{fmtEnd(g.endsAt)}</time>. Entries received outside this period are not accepted. We may close entries early or extend the period; if we do, the new date is shown on the <Link href={page}>giveaway page</Link>.</p>
        ) : (
          <p>The entry period of each giveaway is shown on the <Link href={page}>giveaway page</Link>. No giveaway is open right now.</p>
        )}

        <h2>5. How to enter</h2>
        <ol>
          <li>Sign in with Steam on the <Link href={page}>giveaway page</Link>. Sign-in happens on Steam’s own website; we receive only your public SteamID.</li>
          <li>Enter your email address. You may also add your Steam trade link now or wait until you win. Your choice has no effect on your odds. A trade link that belongs to a different Steam account is rejected.</li>
          <li>Confirm that you accept these rules and that you meet the age and lawfulness conditions.</li>
        </ol>
        <p><strong>One entry per person and Steam account per draw.</strong> You can update your email and trade link until entries close, and you can withdraw your entry on the giveaway page at any time before you win.</p>

        <h2>6. Tickets and the name bonus</h2>
        <ul>
          <li>Every valid entry counts as <strong>1 ticket</strong>.</li>
          {bonus > 0 && <li>If your Steam display name contains <strong>{tag}</strong> (upper or lower case does not matter), your entry receives <strong>{bonus} extra tickets</strong>, for {1 + bonus} tickets before daily bonuses. This is optional and free.</li>}
          {bonus > 0 && <li>We read your display name from Steam when you enter and whenever you press “Re-check my name”.</li>}
          {bonus > 0 && <li><strong>The name must still contain {tag} when the winners are drawn.</strong> Immediately before the draw we read the display names again from Steam. An entry whose name no longer contains it, or whose profile Steam does not return, retains its base ticket and any daily tickets.</li>}
          <li>After entering, sign in and click Claim one more entry once per UTC calendar day for one extra ticket, including the day you enter. Daily tickets accumulate until closing. Days reset at 00:00 UTC. Withdrawing removes all tickets.</li>
        </ul>

        <h2>7. The draw</h2>
        <p>After entries close, the winners are selected at random by our server. Every ticket has an equal chance. The selection uses a cryptographically secure random number generator and is made without replacement, so one entry can win only once{g ? <> and there are up to {g.winnersCount} different winners</> : null}. Disqualified entries are not included. If there are fewer eligible entries than prizes, the remaining prizes are not awarded. The draw is recorded in our internal audit log. Our decision on the result is final.</p>

        <h2>8. Prizes</h2>
        {g && <p>{g.prizeText}</p>}
        <ul>
          <li>One prize per winner. Prizes are in-game items for Counter-Strike 2.</li>
          <li><strong>There is no cash alternative.</strong> Prizes cannot be exchanged, transferred before delivery or redeemed for money.</li>
          <li>If an announced item becomes unavailable, we may replace it with a comparable item.</li>
          <li>Winners are responsible for any taxes or fees that apply to them where they live.</li>
        </ul>

        <h2>9. Contacting winners</h2>
        <ul>
          <li>We contact each winner by email, at the address given in the entry, within 7 days of the draw.</li>
          <li>If you already supplied your trade link, you do not have to reply. Keep the link valid for delivery.</li>
          <li>If you win without a saved link, you have <strong>24 hours from the time we send your winner email</strong> to add a valid link on the <Link className="underline" href={page + "#enter"}>giveaway page</Link> or reply to that email with your link. Use the same Steam account you entered with. The deadline is shown in UTC on your signed-in entry. We count email replies by the time they arrive.</li>
          <li>If a required link is missing at the deadline, or the winner declines or turns out to be ineligible, the prize is forfeited and <strong>a replacement winner is drawn at random</strong> from the remaining eligible entries.</li>
          <li>We will never ask for your Steam password, Steam Guard codes, an API key, a payment, or for you to send an item first.</li>
        </ul>

        <h2>10. Delivery</h2>
        <ul>
          <li>Prizes are delivered as a <strong>Steam trade offer</strong> sent to the trade link in the entry.</li>
          <li>The winner’s Steam account must be able to receive trade offers and hold the item. Trade holds, trade bans, a full inventory or an invalid trade link are the winner’s responsibility.</li>
          <li>If a prize cannot be delivered for such a reason within {WINNER_RESPONSE_DAYS} days of our first attempt, it is forfeited and a replacement winner may be drawn.</li>
          <li>Steam’s own rules, including any trade or market hold on the item, apply after delivery.</li>
        </ul>

        <h2>11. Disqualification</h2>
        <p>We may disqualify an entry, before or after the draw, for any of the following:</p>
        <ul>
          <li>entering with more than one Steam account, or several people sharing accounts to enter more than once;</li>
          <li>using bots, scripts or any other automation to enter;</li>
          <li>giving false details, or a trade link or email address that is not your own;</li>
          <li>not meeting the eligibility conditions in section 3;</li>
          <li>trying to tamper with the giveaway or the website, or harassing other participants or staff.</li>
        </ul>
        <p>To detect multiple entries we store a keyed hash of the IP address used to enter, not the address itself. A disqualified winner forfeits the prize and a replacement is drawn.</p>

        <h2>12. Private draw</h2>
        <p>Only authorised staff can see the winner list. Staff contact winners individually. We do not publish your email address, trade link or SteamID.</p>

        <h2>13. Your data</h2>
        <ul>
          <li><strong>What we collect:</strong> your SteamID and Steam display name, your email address, your Steam trade link if supplied, your answers to the confirmations, the time of entry and a keyed hash of your IP address.</li>
          <li><strong>Why:</strong> the email address is used to contact winners; the trade link is used to deliver the prize; the SteamID, display name and IP hash are used to run the giveaway fairly (one entry per person, the name bonus, the draw).</li>
          <li><strong>How it is stored:</strong> the email address and trade link are stored encrypted and are visible only to the CS2Police staff who run the giveaway. Each time staff view or export them it is recorded in our audit log.</li>
          <li><strong>How long:</strong> the email address and trade link are <strong>deleted {CONTACT_RETENTION_DAYS} days after the giveaway ends</strong>. The only exception is the email address of entrants who ticked the separate, optional box to receive CS2Police email: it is kept for that purpose until they unsubscribe or ask us to delete it.</li>
          <li><strong>Marketing email is optional.</strong> The box is unticked by default and has no effect on your chances. Giveaway emails include an unsubscribe link. We record the first click on each invitation to measure campaign engagement.</li>
          <li><strong>Your choices:</strong> you can withdraw your entry on the giveaway page, which deletes it together with your email address and trade link. Deleting your CS2Police account also deletes your entry. For anything else, use the <Link href="/contact">contact form</Link> (category “Privacy”). See also the <Link href="/privacy">privacy notice</Link>.</li>
          <li>We do not sell this data or share it with third parties, except service providers that host the website and send our email.</li>
        </ul>

        <h2>14. General</h2>
        <ul>
          <li>We may cancel, suspend or change the giveaway if fraud, technical failure or anything outside our reasonable control prevents it from running fairly. If the giveaway is cancelled before the draw, no prizes are awarded and entries are deleted.</li>
          <li>We are not responsible for entries that are lost, late or incomplete because of technical problems outside our control, or for Steam being unavailable.</li>
          <li>Nothing in these rules limits rights you have under the law of the country where you live that cannot be limited.</li>
          <li>The <Link href="/terms">terms of use</Link> and <Link href="/acceptable-use">acceptable-use policy</Link> of CS2Police also apply.</li>
        </ul>

        {g?.rulesExtra && (
          <>
            <h2>15. Additional terms for this giveaway</h2>
            <p className="whitespace-pre-line">{g.rulesExtra}</p>
          </>
        )}
      </article>
    </DocPage>
  );
}
