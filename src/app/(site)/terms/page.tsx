import Link from "next/link";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/terms";
export const metadata = docMeta({
  title: "Terms of Use for CS2Police Tools and Accounts",
  description: "The terms for using CS2Police: what the service is and is not, Steam sign-in, private cases, the optional Enhanced Report, acceptable use and liability.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Terms of use" eyebrow="Legal" h1="Terms of use" legal
      lead={<p>These terms apply when you use CS2Police.com. In short: the tools are provided as they are, you submit any report yourself through Steam, nobody here can promise a ban, and you agree not to use the service to harass people or to automate reporting.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">1. About the service</h2>
        <p>CS2Police is an independent community project that offers utilities for Counter-Strike 2 players: calculators and configuration tools, public Steam profile and ban lookups, an assistant that helps you prepare one accurate report, a private ban-change watchlist, guides and news. CS2Police is not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency. “Counter-Strike” and “Steam” are trademarks of Valve Corporation.</p>
        <p>By using the site you agree to these terms, the <Link href="/acceptable-use">Acceptable use policy</Link> and the <Link href="/disclaimer">Disclaimer</Link>. How we handle personal data is described in the <Link href="/privacy">Privacy notice</Link>. If you do not agree, please do not use the service.</p>

        <h2>2. What the service does not do</h2>
        <ul>
          <li>It does not submit reports to Valve or Steam. Only you can do that, from your own Steam account, through Steam or in-game.</li>
          <li>It cannot ban anyone, influence Valve’s decisions or tell you what happened to a report.</li>
          <li>It does not detect cheats, and nothing it shows is proof that anyone cheated.</li>
          <li>It does not provide cheats, gameplay automation, live in-match assistance or gambling.</li>
        </ul>

        <h2>3. Accounts and sign-in</h2>
        <ul>
          <li>Most tools need no account. Private cases, the watchlist, saved configurations and Enhanced Report purchases need you to sign in with Steam.</li>
          <li>To use predictions you can create a separate account with an email verification code or sign in with Steam.</li>
          <li>Steam sign-in happens on Steam’s own website. We receive your SteamID only. We will never ask for your Steam password, Steam Guard codes, API key or trade link — anyone who does is not us.</li>
          <li>You are responsible for activity from your account. You can review and revoke signed-in browsers in your dashboard.</li>
          <li>You must be old enough to hold a Steam account under Steam’s rules and must follow the Steam Subscriber Agreement when you use Steam.</li>
        </ul>

        <h2>4. Your cases and content</h2>
        <ul>
          <li>Cases are private to you. You are responsible for what you write in them. Write about what happened in a match, not about who a person is, and do not include anyone’s private information.</li>
          <li>You keep ownership of what you write. You give us permission to store and process it solely to provide the service to you.</li>
          <li>Notes and evidence entries are removed automatically after the retention period shown on the case. Keep your own copy of anything you need for longer.</li>
          <li>“Marked as submitted” records what you told us. We cannot verify it with Valve.</li>
        </ul>

        <h2>5. Limits that prevent misuse</h2>
        <p>To stop the service being used for harassment or coordinated reporting we limit how many cases you can prepare per day, merge repeat cases about the same account, cap watchlist size and rate-limit lookups. We may change these limits. We may remove content and restrict, suspend or close accounts that break the <Link href="/acceptable-use">Acceptable use policy</Link>. If that happens to you, you can appeal through the <Link href="/contact">contact form</Link> (category “Account appeal”).</p>

        <h2>6. The Enhanced Report (optional paid feature)</h2>
        <ul>
          <li>The Enhanced Report is a one-time purchase for a single case. There is no subscription and nothing renews.</li>
          <li>It contains a deeper summary of public Steam account data, an evidence organiser, a downloadable private case summary and a period of private monitoring of the account’s public ban record.</li>
          <li>Save a private case for free when signed in. Enhanced Report adds a downloadable summary and monitoring of public Steam ban records. <strong>Only Valve issues a ban.</strong> Do not use it unless you believe the player broke the rules, and do not mass-report friends as a joke.</li>
          <li>The price is shown in US dollars at checkout and is set on our servers. Payment is made in cryptocurrency through a hosted invoice at NOWPayments. Delivery is automatic once the payment is confirmed on-chain.</li>
          <li>Payment handling, underpayments, overpayments and refunds are covered by the <Link href="/refund-policy">Payments &amp; refunds policy</Link>, which forms part of these terms.</li>
          <li>Paid features may be switched off at any time; while checkout is off, no order can be created and nothing can be charged.</li>
        </ul>

        <h3>CS2 match predictions</h3>
        <p>Free accounts can open one new prediction per UTC day. Premium costs US$29.99 for 20 per day. Ultimate costs US$49.99 with no daily limit on available forecasts. Both plans last one prepaid month. Renewals and plan changes start when existing access expires. There are no automatic charges.</p>
        <p>Availability depends on the match schedule and team history. GuessFC probabilities are estimates for information and entertainment. They offer no guarantee of a result or financial return.</p>
        <h2>7. Data from Steam and third parties</h2>
        <p>Profile, ban and status information is shown as provided by Steam’s official Web API at the time of the request. It can be incomplete, delayed, cached or unavailable, and Steam does not disclose which game a ban applies to or why. When a data source is unavailable we say so rather than guess. Links to other sites are provided for convenience; we are not responsible for their content.</p>

        <h2>8. Our content and brand</h2>
        <p>The site’s original text, design, code and logo belong to CS2Police. You may link to any public page. Some calculators can be embedded on other sites under the terms on the <Link href="/embed">embed page</Link>, and the brand may be used as described in the <Link href="/media-kit">media kit</Link>. Please do not copy the site wholesale or present our tools as your own.</p>

        <h2>9. Availability and changes</h2>
        <p>We try to keep the service running and accurate, but it is provided “as is” and “as available”. Tools may change, be limited or be withdrawn. We may update these terms; the date at the top shows the latest version, and continuing to use the service after a change means you accept the updated terms.</p>

        <h2>10. Disclaimer of warranties and limit of liability</h2>
        <p>To the fullest extent the law allows, we give no warranty that the service will be uninterrupted, error-free or fit for a particular purpose, and we are not liable for indirect or consequential losses, for actions taken by Valve or Steam on any account, or for losses caused by cryptocurrency network fees, price movements or payments sent to the wrong address or network. Where liability cannot be excluded, it is limited to the amount you paid us in the twelve months before the claim. Nothing in these terms removes rights that the law gives you and that cannot be waived.</p>

        <h2>11. Governing law</h2>
        <p>The governing-law and dispute-resolution clause will be finalised during the legal review that must take place before paid features launch. Until then, please bring any concern to us first through the <Link href="/contact">contact form</Link> so we can try to resolve it.</p>

        <h2>12. Contact</h2>
        <p>Questions about these terms: <Link href="/contact">contact us</Link>. To report misuse of the service: <Link href="/report-abuse">report abuse</Link>.</p>
      </article>
    </DocPage>
  );
}
