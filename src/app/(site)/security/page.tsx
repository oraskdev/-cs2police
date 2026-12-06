import Link from "next/link";
import { Notice } from "@/components/ui";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/security";
export const metadata = docMeta({
  title: "Security: Report a Vulnerability to CS2Police",
  description: "Responsible disclosure for CS2Police.com: how to report a security issue, what is in scope, what we ask of researchers and what you can expect from us in return.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Security" eyebrow="Security" h1="Security and responsible disclosure"
      lead={<p>CS2Police handles Steam identities, private cases and payment records, so we want to hear about security problems quickly. If you have found a vulnerability, report it privately through the contact form using the category “Security”. We acknowledge reports within 72 hours.</p>}
      aside={<Notice title="Machine-readable contact">Our <a className="underline" href="/.well-known/security.txt">security.txt</a> file lists the same contact and this policy.</Notice>}>
      <article className="prose-cs">
        <h2 className="!mt-0">How to report</h2>
        <ol>
          <li>Open the <Link href="/contact">contact form</Link> and choose the category <strong>“Security”</strong>.</li>
          <li>Describe the issue, the affected address or endpoint, and clear steps to reproduce it. A short proof of concept helps.</li>
          <li>Add an email address so we can reply — or sign in first, and you can follow the reply on the contact page.</li>
        </ol>
        <p>Please do not post vulnerabilities publicly, in the abuse form or on social media before we have had a chance to fix them. Do not include other people’s personal data in a report; describe how it could be reached instead.</p>

        <h2>What you can expect from us</h2>
        <ul>
          <li>An acknowledgement within 72 hours.</li>
          <li>An honest assessment, and updates as we investigate and fix the issue.</li>
          <li>No legal action or account penalty for research carried out in good faith within this policy.</li>
          <li>Credit for the finding if you would like it, once the issue is fixed.</li>
        </ul>
        <p>CS2Police is a small independent project and does not run a paid bug-bounty programme. We cannot offer monetary rewards.</p>

        <h2>In scope</h2>
        <ul>
          <li><code>cs2police.com</code> and its pages, sign-in flow and internal APIs under <code>/api/</code>.</li>
          <li>Authentication and session handling, including the Steam sign-in round trip.</li>
          <li>Access control — for example reaching another user’s case, order, watchlist, saved configuration or ticket.</li>
          <li>The admin area’s authorisation and two-factor checks.</li>
          <li>Payment handling on our side: order creation, webhook verification and fulfilment logic.</li>
          <li>Injection, cross-site scripting, request forgery, server-side request forgery and exposure of secrets.</li>
        </ul>

        <h2>Out of scope</h2>
        <ul>
          <li>Services we do not operate: Steam and Valve, NOWPayments, our hosting provider and other third parties. Report those to their owners.</li>
          <li>Denial-of-service, volumetric or load testing, and anything that degrades the service for others.</li>
          <li>Social engineering or phishing of staff or users, and physical attacks.</li>
          <li>Reports generated purely by automated scanners without a demonstrated impact.</li>
          <li>Missing best-practice headers or settings with no practical exploit, rate-limit observations without a bypass, and self-inflicted issues that need a compromised device or browser.</li>
        </ul>

        <h2>What we ask of you</h2>
        <ul>
          <li><strong>Use only your own accounts and data.</strong> Do not access, change or delete anything that belongs to someone else. If you reach other people’s data by accident, stop, do not keep it, and tell us.</li>
          <li><strong>Do not pay with real funds to test payments</strong>, and do not attempt to obtain paid features without paying beyond what is needed to demonstrate the issue.</li>
          <li><strong>No automated mass requests.</strong> Keep testing gentle; the <Link href="/acceptable-use">acceptable use policy</Link> otherwise forbids automation, and this policy is the only exception.</li>
          <li><strong>Give us reasonable time</strong> to fix the issue before disclosing it — we suggest 90 days, sooner if we confirm a fix earlier.</li>
          <li><strong>Do not use a finding</strong> to look up, track or harass any player.</li>
        </ul>

        <h2>How we protect the service</h2>
        <ul>
          <li>Sign-in is delegated to Steam; we never handle Steam passwords or Steam Guard codes.</li>
          <li>Session tokens are random and stored only as hashes; you can review and revoke your sessions in the dashboard.</li>
          <li>Private case notes and evidence entries are encrypted at rest with authenticated encryption.</li>
          <li>State-changing requests are checked for same-origin, and a content-security policy restricts scripts to our own origin and an owner-configured tag origin, and blocks framing outside the documented embeds.</li>
          <li>Staff access is role-based, needs two-factor authentication, and administrative actions are written to an append-only audit log.</li>
          <li>Payment webhooks are signature-checked and independently confirmed with the provider before anything is delivered.</li>
          <li>Outbound requests go only to a fixed list of provider hosts; the service never fetches an address supplied by a user.</li>
        </ul>
        <p>We do not claim any security certification. These are descriptions of how the service is built, not guarantees.</p>

        <h2>Something that is not a vulnerability?</h2>
        <p>For harassment or misuse of the service, use <Link href="/report-abuse">Report abuse</Link>. For account or payment problems, use the <Link href="/contact">contact form</Link>. If someone is asking for your Steam password or codes while claiming to be CS2Police, it is not us — do not share them.</p>
      </article>
    </DocPage>
  );
}
