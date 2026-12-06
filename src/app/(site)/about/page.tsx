import Link from "next/link";
import { abs, organizationLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { Notice } from "@/components/ui";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/about";
export const metadata = docMeta({
  title: "About CS2Police: Who We Are and How We Work",
  description: "CS2Police is an independent community project for CS2 players. Read our data sources, how tools are verified, editorial standards, AI policy and corrections process.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="About & methodology" eyebrow="About" h1="About CS2Police and our methodology"
      lead={<p>CS2Police is an independent community project that builds honest utilities for Counter-Strike 2 players: tools that say where their data comes from, show their working, and never pretend to have powers no third party has.</p>}
      aside={<Notice title="Our position" tone="info">No automated reporting. No report-account networks. No ban guarantees. No public accusations.</Notice>}>
      <article className="prose-cs">
        <h2 className="!mt-0">Who we are</h2>
        <p>CS2Police is run as an independent community project by people who play Counter-Strike. It started from a simple frustration: searching for a way to report a cheater mostly turns up “report bot” services that break Steam’s rules and promise results nobody can verify. We wanted the opposite — a place that helps you file <Link href="/report-cs2-player">one accurate report yourself</Link>, tells you the truth about its limits, and gives you useful tools on the way.</p>
        <p><strong>We are not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency.</strong> The name is a figure of speech about fair play. We hold no official status, we cannot ban anyone, and we do not know what Valve does with a report. Counter-Strike and Steam are trademarks of Valve Corporation.</p>

        <h2>What we will not do</h2>
        <ul>
          <li>Submit reports for you, run reporting accounts, or automate reporting in any way.</li>
          <li>Promise or imply a ban, or quote a “success rate”.</li>
          <li>Publish lists of reported or suspected players, or treat any data point as proof of cheating.</li>
          <li>Ask for your Steam password, Steam Guard codes, API key or trade link.</li>
          <li>Offer cheats, live in-match assistance, gameplay automation or gambling.</li>
          <li>Invent numbers. There are no fake counters, testimonials, ratings or made-up professional settings on this site.</li>
        </ul>

        <h2>Where our data comes from</h2>
        <table>
          <thead><tr><th>Data</th><th>Source</th><th>Notes</th></tr></thead>
          <tbody>
            <tr><td>Steam profiles and public ban counts</td><td>Steam’s official Web API</td><td>Shown as provided by Steam with the fetch time. Cached briefly. Steam does not disclose which game a ban applies to or why.</td></tr>
            <tr><td>Sign-in</td><td>Steam’s own sign-in page (OpenID)</td><td>We receive your SteamID only.</td></tr>
            <tr><td>CS2 player counts and service status</td><td>Official Steam Web API endpoints</td><td>Displayed with a timestamp; shown as unavailable when Steam does not answer.</td></tr>
            <tr><td>Patch notes and game news</td><td>Valve’s official announcements for Counter-Strike 2</td><td>Each item links to and dates the original announcement.</td></tr>
            <tr><td>Ban-change history</td><td>Our own observations of the public ban record</td><td>Only covers periods in which an account was on someone’s private watchlist; never a complete history.</td></tr>
            <tr><td>Calculators and converters</td><td>Published formulas and in-game behaviour</td><td>Each tool page lists its formula, sources and limits. Most run entirely in your browser.</td></tr>
          </tbody>
        </table>
        <p>We do not scrape Steam Community pages, buy data, or use unofficial or leaked sources. If a data source is missing or its terms do not allow our use, the tool is marked unavailable rather than filled with estimates.</p>

        <h2>How tools are verified</h2>
        <ul>
          <li><strong>Logic is separated and tested.</strong> Every calculator’s maths lives in a small pure module with automated tests that check worked examples and edge cases. The test suite is part of our release checks.</li>
          <li><strong>Formulas cite a primary source.</strong> Each tool page names where its formula or reference values come from. If we cannot verify a number against a primary source, we leave it out and say so.</li>
          <li><strong>Examples use real worked numbers</strong> so you can check the result by hand.</li>
          <li><strong>Each tool shows a “last reviewed” date.</strong> Games change; content that has not been reviewed for a long time is flagged internally for another look.</li>
          <li><strong>Unavailable means unavailable.</strong> When Steam or another source is down, we show that state. It is never rendered as zero or as a clean result.</li>
          <li><strong>Heuristics are labelled.</strong> Any rule-of-thumb output is marked as uncertain and never worded as a finding about a person.</li>
        </ul>

        <h2>Editorial standards</h2>
        <ul>
          <li><strong>Answer first.</strong> Pages lead with the direct answer, then the explanation and the caveats.</li>
          <li><strong>Sources are linked</strong>, with preference for primary sources: Valve’s announcements, Steam Support and the Steamworks documentation.</li>
          <li><strong>We separate fact from opinion</strong> and say when something is unknown — for example, how Valve weighs reports.</li>
          <li><strong>No accusations.</strong> We do not name individual players as cheaters, and we do not publish content designed to direct reports at anyone.</li>
          <li><strong>No paid placement.</strong> We do not publish sponsored articles or sell rankings. The only thing we sell is the optional Enhanced Report, described on the <Link href="/refund-policy">payments page</Link>.</li>
        </ul>

        <h3>AI-assisted drafts</h3>
        <p>Some news items — mainly summaries of official patch notes — begin as an AI-assisted draft. Those drafts are <strong>source-gated and reviewed</strong>:</p>
        <ul>
          <li>The AI is given only the public source text (the Valve announcement). No personal data, cases or account information is ever sent to it.</li>
          <li>An automated gate rejects any draft that contains a number not present in the source, copies sentences verbatim from the source, or is missing the required structure.</li>
          <li>By default a draft that passes the gate goes to a human editor, who reviews it against the source before it is published.</li>
          <li>The draft’s source link, source date and provenance are stored with the article, and the published article links to the original.</li>
        </ul>
        <p>Tool logic, formulas and legal documents are not generated at publish time by AI; they are written, tested and reviewed like the rest of the codebase.</p>

        <h2>Corrections policy</h2>
        <ul>
          <li>If you find an error — a wrong formula, an outdated command, a broken source — tell us through the <Link href="/contact">contact form</Link>. Please include the page address and, if you can, a source.</li>
          <li>We fix confirmed errors as quickly as we can and update the page’s “last updated” date.</li>
          <li>Changes that affect a result or a factual claim are corrected in place and noted on the page; we do not silently rewrite substantive mistakes.</li>
          <li>If a news item is overtaken by a later announcement, we update it or mark it as outdated rather than leave it standing.</li>
        </ul>

        <h2>Privacy and safety by design</h2>
        <p>Every free tool works without an account. Cases are private, notes are encrypted, and our own analytics are cookieless and honour Do Not Track and Global Privacy Control. The service has daily limits, de-duplication and campaign detection to make it hard to misuse as a harassment tool. Details are in the <Link href="/privacy">privacy notice</Link> and the <Link href="/acceptable-use">acceptable use policy</Link>.</p>

        <h2>Get in touch</h2>
        <p>Questions, corrections and press enquiries: <Link href="/contact">contact us</Link>. To report misuse of the service: <Link href="/report-abuse">report abuse</Link>. Security researchers: see the <Link href="/security">security page</Link>. Brand assets are in the <Link href="/media-kit">media kit</Link>.</p>
      </article>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "AboutPage", name: "About CS2Police and our methodology", url: abs(PATH), about: organizationLd() }} />
    </DocPage>
  );
}
