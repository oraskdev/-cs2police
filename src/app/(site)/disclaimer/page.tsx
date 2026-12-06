import Link from "next/link";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/disclaimer";
export const metadata = docMeta({
  title: "Disclaimer: Independence, Data Limits and No Guarantees",
  description: "CS2Police is not affiliated with Valve or Steam, cannot guarantee bans, shows Steam data as provided by Steam, and labels heuristic results as uncertain. Read the limits.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Disclaimer" eyebrow="Legal" h1="Disclaimer" legal
      lead={<p>CS2Police is an independent community service. It is not affiliated with Valve, cannot guarantee that anyone will be banned, shows Steam data exactly as Steam provides it, and treats every heuristic as uncertain.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">Not affiliated with Valve, Steam or any authority</h2>
        <p>CS2Police is not affiliated with, endorsed by, sponsored by or connected to Valve Corporation, Steam or any law-enforcement agency. The word “police” in the name is a figure of speech about fair play; we have no official status or powers of any kind. Counter-Strike, Counter-Strike 2, Steam and VAC are trademarks of Valve Corporation. We do not use Valve logos or game artwork.</p>

        <h2>No guarantee of bans or outcomes</h2>
        <ul>
          <li>We do not submit reports. You submit your own report through Steam or in-game.</li>
          <li>Only Valve decides whether an account is banned. Valve does not tell third parties whether a report was received, reviewed or acted on, so nobody — including us — can verify the outcome of a report.</li>
          <li>Nothing on this site, free or paid, increases the chance of a ban. The Enhanced Report organises information for you; it does not add weight or volume to a report.</li>
          <li>If the public ban record of an account changes after you reported it, that does not show your report caused it.</li>
        </ul>

        <h2>Steam data is shown “as provided by Steam”</h2>
        <ul>
          <li>Profile and ban information comes from Steam’s official Web API and is shown as received, with the time it was fetched. It may be cached for a short period, delayed or temporarily unavailable.</li>
          <li>Steam reports ban counts, not details. It does not disclose which game a VAC or game ban applies to or why it was issued, and neither can we.</li>
          <li>A private profile limits what Steam shares. “Not shared by this profile” and “unavailable” mean exactly that — they are never a sign of anything, and never the same as “clean”.</li>
          <li>Account age, Steam level, playtime, privacy settings and past bans do not show how someone played a particular match.</li>
        </ul>

        <h2>Heuristics are uncertain</h2>
        <p>Some tools summarise data with rules of thumb — for example flagging that an account is new or that a profile is private. These outputs are labelled as heuristics. They are observations, not findings, and they are frequently true of ordinary legitimate players. <strong>Never treat a heuristic as evidence of cheating</strong>, and never use one to accuse someone publicly.</p>

        <h2>Calculators and reference content</h2>
        <p>Calculators, converters, command references and guides are provided for information. We cite primary sources and test the formulas, but games change with updates and mistakes are possible. Check important values in-game. If you spot an error, tell us through the <Link href="/contact">contact form</Link> — our corrections policy is on the <Link href="/about">about page</Link>.</p>

        <h2>News and AI-assisted drafts</h2>
        <p>News items about game updates are based on Valve’s public announcements and link to the source. Some are drafted with AI assistance; those drafts must pass an automated check against the source and, by default, are reviewed by a human editor before publication. The original Valve announcement is always the authority.</p>

        <h2>Payments</h2>
        <p>Cryptocurrency payments are irreversible on the network, subject to network fees we do not control, and processed by a third-party provider. See the <Link href="/refund-policy">Payments &amp; refunds policy</Link>.</p>

        <h2>No professional advice</h2>
        <p>Nothing on this site is legal, financial or professional advice. Use of the service is governed by the <Link href="/terms">Terms of use</Link>.</p>
      </article>
    </DocPage>
  );
}
