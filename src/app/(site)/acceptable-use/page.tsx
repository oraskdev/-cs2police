import Link from "next/link";
import { getSetting } from "@/lib/settings";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/acceptable-use";
export const metadata = docMeta({
  title: "Acceptable Use Policy: Rules for Using CS2Police",
  description: "What is not allowed on CS2Police: harassment, mass or coordinated reporting, false reports, automation and scraping — and how we enforce the rules and handle appeals.",
  path: PATH,
});
export const revalidate = 3600;

export default async function Page() {
  const [perDay, windowDays, watchMax] = await Promise.all([getSetting("limit.cases_per_day"), getSetting("limit.cases_per_target_days"), getSetting("limit.watchlist_max")]);
  return (
    <DocPage path={PATH} crumb="Acceptable use" eyebrow="Legal" h1="Acceptable use policy" legal
      lead={<p>CS2Police exists to make one honest report easier — not to help anyone pile on, punish or track another person. These rules apply to everyone who uses the site, signed in or not.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">Use it for one accurate report</h2>
        <p>The intended use is simple: you played a match, you believe a player broke the rules, you prepare a single accurate report and you submit it yourself through Steam or in-game. Then you move on.</p>

        <h2>What is not allowed</h2>
        <h3>No harassment</h3>
        <ul>
          <li>Do not use lookups, cases or watchlists to stalk, intimidate, dox, shame or retaliate against anyone.</li>
          <li>Do not publish case files, summaries or lookup results to accuse a named player. Nothing on CS2Police is proof of cheating.</li>
          <li>Do not put private information about another person — real name, address, social accounts, photos — in a case.</li>
        </ul>
        <h3>No mass or coordinated reporting</h3>
        <ul>
          <li>Do not organise, encourage or take part in campaigns where many people report the same account.</li>
          <li>Do not use several accounts to prepare cases against one player, or to get around per-account limits.</li>
          <li>Do not ask us to report for you. We have no reporting accounts and never submit reports.</li>
        </ul>
        <h3>No false reports</h3>
        <ul>
          <li>Do not prepare a report you know to be untrue, or choose a reason you know does not apply.</li>
          <li>Do not report someone because they beat you, because of who they are, or to gain an advantage in a match, tournament or dispute.</li>
        </ul>
        <h3>No automation or scraping of the service</h3>
        <ul>
          <li>Do not use bots, scripts or other automated means to create cases, run lookups, add watchlist entries or collect data from the site or its internal APIs.</li>
          <li>Do not bypass or probe rate limits, access controls or sign-in, and do not resell or re-serve our output.</li>
          <li>Ordinary search-engine crawling of public pages within <code>robots.txt</code>, and the documented <Link href="/embed">iframe embeds</Link>, are fine.</li>
        </ul>
        <h3>Other misuse</h3>
        <ul>
          <li>Do not impersonate Valve, Steam, CS2Police staff or any authority, or suggest that a document from this site is official.</li>
          <li>Do not use the service for cheating, cheat development, account trading, gambling or anything unlawful.</li>
          <li>Do not attempt to disrupt the service or access other users’ data. If you have found a vulnerability, report it through the <Link href="/security">security page</Link> instead.</li>
        </ul>

        <h2>Safeguards built into the service</h2>
        <ul>
          <li>You cannot prepare a case about your own account.</li>
          <li>Each account can prepare at most {perDay} new cases per day.</li>
          <li>Preparing another case for the same player within {windowDays} days reopens your existing case instead of creating a duplicate.</li>
          <li>The free watchlist holds up to {watchMax} accounts.</li>
          <li>There are no bulk actions, no public lists of reported players and no public counters of reports against an account.</li>
          <li>When many different users prepare cases about the same account within a short period, the pattern is flagged to staff for review as a possible campaign.</li>
        </ul>

        <h2>What happens if you break these rules</h2>
        <p>Depending on what happened, we may remove the content involved, restrict report preparation or checkout on your account, suspend the account or close it. Serious cases — threats, doxxing, coordinated harassment — lead to immediate suspension. A purchase does not exempt an account from these rules.</p>
        <p>If you think we got it wrong, you can appeal through the <Link href="/contact">contact form</Link> using the category “Account appeal”. A different staff member will look at it where possible.</p>

        <h2>Report misuse</h2>
        <p>If you see CS2Police being used to target someone — including you — tell us through <Link href="/report-abuse">Report abuse</Link>. You do not need an account.</p>
      </article>
    </DocPage>
  );
}
