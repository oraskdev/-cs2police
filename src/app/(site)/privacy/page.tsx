import Link from "next/link";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { DocPage, docMeta } from "./doc";

const PATH = "/privacy";
export const metadata = docMeta({
  title: "Privacy Notice: What CS2Police Collects and Why",
  description: "Plain-English privacy notice for CS2Police: Steam data we receive, encrypted private cases, cookieless analytics, processors, retention, export, deletion.",
  path: PATH,
});
export const revalidate = 3600;

export default async function Page() {
  const [evidenceDays, archDays, pvDays, cacheMin, monDays] = await Promise.all([
    getSetting("retention.evidence_days"), getSetting("retention.archived_case_days"), getSetting("retention.pageviews_days"), getSetting("retention.cache_minutes"), getSetting("premium.monitoring_days"),
  ]);
  const googleTag = !!env.gtmId;
  return (
    <DocPage path={PATH} crumb="Privacy notice" eyebrow="Legal" h1="Privacy notice" legal
      lead={<p>CS2Police collects as little as it can. Most free tools work without an account. If you sign in with Steam, we receive your public SteamID from Steam — never your password. Your cases are private, your notes are encrypted, our own analytics use no cookies, and you can export or delete your data yourself from the dashboard.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">Who we are</h2>
        <p>CS2Police (“we”, “us”) is an independent community project that runs CS2Police.com. We are not affiliated with Valve Corporation, Steam or any law-enforcement body. You can reach us through the <Link href="/contact">contact form</Link> (category “Privacy” for privacy questions).</p>

        <h2>What we collect</h2>
        <h3>If you only browse or use the free tools</h3>
        <ul>
          <li><strong>Cookieless page statistics.</strong> For each page view we record the page path, the website that referred you (host name only), campaign tags in the link, a device class (mobile, tablet or desktop), your browser language, a two-letter country code when our hosting edge supplies one, and whether the visit looks automated.</li>
          <li><strong>A daily-rotating visitor ID.</strong> To count visitors without cookies we compute a keyed hash of your IP address, your browser’s user-agent and today’s date. The hash changes every day, cannot be linked across days and cannot be turned back into an IP address. <strong>We do not store your raw IP address</strong> in analytics.</li>
          <li><strong>Tool usage events.</strong> When you complete an action in a tool we may record the event name and tool name (for example “tool_complete” for the eDPI calculator) with the same daily hash. We do not record what you typed into a calculator. Searches in the tools directory are recorded as the search text and the number of results, so we can see what people could not find.</li>
          <li><strong>Opt-out signals are honoured.</strong> If your browser sends Do Not Track or Global Privacy Control, page views and tool events from it are not recorded at all.</li>
          {googleTag ? (
            <li><strong>Google tag on public pages.</strong> In addition to our own statistics, public pages load a Google tag (Google Tag Manager) configured by the site owner, which can load Google’s measurement products such as Google Analytics. It is <strong>never loaded on private areas</strong> — the dashboard, cases, checkout, profile lookups, sign-in and embedded tools — so case IDs and looked-up SteamIDs are not sent to Google, and it is <strong>not loaded at all</strong> when your browser sends Global Privacy Control or Do Not Track. When it does load, Google receives your IP address, browser details and the address of the public page, and may set its own cookies.</li>
          ) : env.clarityId ? null : (
            <li><strong>No third-party analytics.</strong> No Google Analytics or other third-party analytics or advertising script is loaded on this site at present.</li>
          )}
          {!!env.clarityId && <li><strong>Microsoft Clarity on public pages.</strong> Public pages load Microsoft Clarity, configured by the site owner, which records how pages are used (clicks, scrolling, and replays of visits) to help improve them. Clarity masks text typed into form fields. It is <strong>never loaded on private areas</strong> — the dashboard, cases, checkout, profile lookups, sign-in and embedded tools — and it is <strong>not loaded at all</strong> when your browser sends Global Privacy Control or Do Not Track.</li>}
          <li><strong>Lookups.</strong> When you look up a Steam profile, the SteamID or profile link you enter is sent to our server and on to Steam’s official Web API. The public result is cached for about {cacheMin} minutes so repeat lookups do not hit Steam again, and cached profiles are purged within 7 days.</li>
          <li><strong>Abuse prevention.</strong> Rate limits use a keyed hash of your IP address that expires with the limit window (minutes to a day).</li>
        </ul>

        <h3>Email sign-in and predictions</h3>
        <p>For a separate prediction account we verify and store your email address. Resend delivers a single-use code. We store a keyed digest and limit requests. We use the same session records described below. An email sign-in cannot open a Steam account.</p>
        <p>We save the match, forecast, language and time you opened it for your history and daily allowance until account deletion. Our server requests fixtures and predictions from GuessFC without sending your account details. Your browser may contact the team image provider or GuessFC when it displays team logos or the embedded panel, disclosing your IP address.</p>
        <h3>If you sign in with Steam</h3>
        <p>Sign-in happens on Steam’s own website. Steam tells us one thing: your SteamID. We never see or ask for your Steam password, Steam Guard codes or cookies. We then store:</p>
        <ul>
          <li><strong>Your SteamID and public profile fields</strong> — display name, avatar image address and profile link — read from Steam’s public Web API when you sign in.</li>
          <li><strong>Session records</strong> — when you signed in and were last active, a shortened browser description (user-agent) and a keyed hash of your IP address. The session token itself is stored only as a hash.</li>
          <li><strong>How you found us</strong> — if the link you arrived through carried campaign tags, the channel and tags may be saved once with your account, along with a two-letter country code when available.</li>
          <li><strong>Page views linked to your account.</strong> While you are signed in, the page-view records described above also carry your internal account ID, unless your browser sends Do Not Track or Global Privacy Control. They are included in your data export and unlinked when you delete your account.</li>
        </ul>

        <h3>Optional email address</h3>
        <p>For Steam accounts email is optional. If you add one, we store it and whether it has been verified, and use it only for notifications you switch on and for replies to support requests. All notification preferences are off by default and we do not send marketing email.</p>

        <h3>Private cases</h3>
        <ul>
          <li>The SteamID and public name of the player the case is about, the report reason you chose, any match context you typed, the case status and timestamps.</li>
          <li><strong>Your notes and organised evidence entries are encrypted</strong> (AES-256-GCM) before they are stored, and are removed automatically {evidenceDays} days after you add them.</li>
          <li>Cases are visible only to you. Staff can open a case only for moderation — for example after an abuse report — and that access is recorded in an audit log.</li>
          <li>We never send a case to Valve or Steam. Only you can submit a report.</li>
          <li>If you choose to sign in to save a draft, this tab uses session storage to restore your notes once within 15 minutes. We clear the obsolete reporting consent cookie on the report page.</li>
        </ul>

        <h3>Watchlists and ban monitoring</h3>
        <p>For each account you watch we store its SteamID, public name, the last public ban counts we saw and when we last checked. When the public ban record of a watched account changes we keep a dated record of the change. Enhanced Report monitoring entries expire after {monDays} days.</p>

        <h3>Orders and payments</h3>
        <p>If you buy an Enhanced Report we store the order ID, product, price in USD, the cryptocurrency you chose, the invoiced and received amounts, the payment provider’s invoice and payment references, the blockchain transaction ID, the order status and timestamps. <strong>We never receive or store card details</strong> — there is no card payment. Crypto invoices are created and processed by NOWPayments on their own hosted page, and we never hold your wallet keys or your funds in custody.</p>

        <h3>Support and abuse reports</h3>
        <p>When you contact us or report abuse we keep your message, the category, any email address you provide and our replies.</p>

        <h3>Saved tool settings</h3>
        <p>Tool preferences are kept in your own browser’s local storage under keys that begin with <code>cs2p:</code> (for example a crosshair draft). They stay on your device unless you choose “save to account” while signed in, in which case the saved configuration is stored with your account until you delete it.</p>

        <h2>Cookies</h2>
        <p>CS2Police itself does not set advertising or analytics cookies, and fonts are served from our own domain. We set only:</p>
        <table>
          <thead><tr><th>Cookie</th><th>Purpose</th><th>Lifetime</th></tr></thead>
          <tbody>
            <tr><td><code>cs2p_email_login</code></td><td>Links a one-time code to the requesting browser.</td><td>10 minutes</td></tr>
            <tr><td><code>cs2p_session</code></td><td>Strictly necessary. Keeps you signed in. HttpOnly, SameSite=Lax.</td><td>Up to 30 days (12 hours for staff)</td></tr>
            <tr><td><code>cs2p_oid</code></td><td>Strictly necessary. Protects the Steam sign-in round trip from forgery.</td><td>10 minutes</td></tr>
            <tr><td><code>cs2p_acq</code></td><td>Carries the campaign tags from the link you arrived through across the sign-in round trip. Set only when you start a sign-in and such tags exist.</td><td>10 minutes</td></tr>
            {!!env.clarityId && <tr><td>Microsoft Clarity cookies (for example <code>_clck</code>, <code>_clsk</code>)</td><td>Set by Microsoft Clarity on public pages to group page views into a session. Not set on private areas, and not set when your browser sends Global Privacy Control or Do Not Track.</td><td>Set by Microsoft; up to 1 year</td></tr>}
            {googleTag && <tr><td>Google cookies (for example <code>_ga</code>)</td><td>Set by Google’s measurement products if the Google tag loads them on a public page. Not set on private areas, and not set when your browser sends Global Privacy Control or Do Not Track.</td><td>Set by Google; up to 2 years</td></tr>}
          </tbody>
        </table>
        {googleTag
          ? <p>Our own cookies are needed for a feature you ask for (signing in). To prevent the Google tag and its cookies, switch on Global Privacy Control or Do Not Track in your browser, or block third-party scripts; the site works fully without them.</p>
          : <p>Because these cookies are needed for a feature you ask for (signing in), there is no cookie banner.</p>}

        <h2>Data about other players</h2>
        <p>When you upload your own CS2 match, the demo is parsed on our server and the temporary file is removed after processing. Your private report contains player names, match statistics and replay evidence. For players with review signals on more than half their firearm kills, we temporarily keep the Steam account identifier encrypted to open the correct profile if you choose to prepare a report. Access expires after 24 hours and hourly cleanup removes these identifiers. You can delete the whole analysis at any time.</p>
        <p>The free Chrome report helper passes the reviewed draft in the Steam profile link fragment. Avoid including private details. You control whether to submit on Steam.</p>
        <p>Lookups, cases and watchlists involve Steam accounts that belong to other people. We only process information that Steam itself makes public through its official Web API — profile name, avatar, visibility, account creation date, level, playtime where shared, and ban counts — plus what a user writes in their own private case. We do not publish lists of reported or suspected players, and we never present any of this as proof of cheating. If you believe CS2Police is being used to target you, tell us through <Link href="/report-abuse">Report abuse</Link>.</p>

        <h2>Who processes data for us</h2>
        <table>
          <thead><tr><th>Provider</th><th>What for</th><th>What they receive</th></tr></thead>
          <tbody>
            <tr><td>Render</td><td>Hosting and the database</td><td>Everything stored by the service, on our behalf</td></tr>
            <tr><td>Valve (Steam Web API and Steam sign-in)</td><td>Sign-in and public profile lookups</td><td>The SteamIDs being looked up; your sign-in happens on Steam directly</td></tr>
            <tr><td>NOWPayments</td><td>Crypto invoices for the Enhanced Report</td><td>Our order ID, the price and the currency you chose; whatever you provide on their invoice page</td></tr>
            <tr><td>Resend</td><td>Sending service emails and receiving partnership enquiries</td><td>Email addresses, message content and any attachments you send by email</td></tr>
            {!!env.clarityId && <tr><td>Microsoft (Clarity)</td><td>Usage insight on public pages: aggregated heatmaps and session replays of how pages are used</td><td>IP address, browser details, public page addresses, clicks and scrolling. Text typed into form fields is masked by Clarity. Never loaded on private pages, cases or lookups, and skipped when your browser sends Global Privacy Control or Do Not Track</td></tr>}
            {googleTag && <tr><td>Google (Google Tag Manager and measurement products)</td><td>Audience measurement on public pages</td><td>IP address, browser details and public page addresses — never private pages, cases or lookups</td></tr>}
            <tr><td>Anthropic</td><td>AI-assisted drafting of news articles from public Valve announcements</td><td>Public source text only — no personal data, no cases, no account information</td></tr>
          </tbody>
        </table>
        <p>We do not sell personal data, show advertising on the site, or share data with data brokers. We may disclose information when the law requires it.</p>

        <h2>How long we keep things</h2>
        <table>
          <thead><tr><th>Data</th><th>Default retention</th></tr></thead>
          <tbody>
            <tr><td>Case notes and organised evidence</td><td>Removed automatically after {evidenceDays} days</td></tr>
            <tr><td>Archived cases</td><td>Deleted {archDays} days after archiving; any case can be deleted by you at any time</td></tr>
            <tr><td>Page views and tool events</td><td>{pvDays} days</td></tr>
            <tr><td>Sessions</td><td>Purged 30 days after they expire or are revoked</td></tr>
            <tr><td>Cached public Steam profiles</td><td>Refreshed after about {cacheMin} minutes; purged within 7 days</td></tr>
            <tr><td>Error logs</td><td>60 days</td></tr>
            <tr><td>Orders and payment records</td><td>Kept as accounting records, including after account deletion</td></tr>
            <tr><td>SteamID of a deleted account</td><td>Kept on the anonymised record so the account is not silently re-created</td></tr>
            <tr><td>Administrative audit log</td><td>Kept as an append-only security record; sensitive values are redacted before writing</td></tr>
            <tr><td>Account profile, watchlist, saved configs, notifications, tickets</td><td>Until you delete them or your account</td></tr>
          </tbody>
        </table>

        <h2>Your choices and rights</h2>
        <ul>
          <li><strong>Export.</strong> Download a JSON file of everything linked to your account from <Link href="/dashboard?tab=privacy">Dashboard → Privacy &amp; data</Link>. It includes your own decrypted notes and never includes secrets.</li>
          <li><strong>Delete.</strong> Delete individual cases, watchlist entries, saved configurations or your email address at any time. Deleting your account removes your cases, watchlist, saved configurations and notifications, signs you out everywhere, blanks your own support messages and anonymises the account record (name, avatar, email and preferences are erased). Order records are kept for accounting. The SteamID stays on the anonymised record so that a deleted account is not silently re-created — signing in again with the same Steam account is refused until you ask support to restore access.</li>
          <li><strong>Sessions.</strong> See and revoke signed-in browsers from the dashboard.</li>
          <li><strong>Notifications.</strong> Everything is opt-in and can be switched off again.</li>
          <li><strong>Other requests.</strong> Depending on where you live, the law may give you further rights — for example to have inaccurate data corrected, to object to some processing, or to complain to your local data-protection authority. Use the <Link href="/contact">contact form</Link> and we will respond.</li>
        </ul>

        <h2>Security</h2>
        <p>Connections use HTTPS. Session tokens are stored hashed, private notes are encrypted at rest, staff access requires two-factor authentication and administrative actions are logged. No system is perfectly secure; if you find a weakness, please see our <Link href="/security">security page</Link>.</p>

        <h2>Children</h2>
        <p>CS2Police is not directed at children and you must be old enough to hold a Steam account under Steam’s own rules to sign in.</p>

        <h2>Changes to this notice</h2>
        <p>If we change what we collect or why, we will update this page and its “last updated” date before the change takes effect.</p>
      </article>
    </DocPage>
  );
}
