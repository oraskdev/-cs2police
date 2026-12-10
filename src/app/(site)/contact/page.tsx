import { PARTNERSHIP_EMAIL } from "@/lib/partnership-address";
import Link from "next/link";
import { Notice } from "@/components/ui";
import { DocPage, docMeta } from "../privacy/doc";
import { ContactForm } from "./ContactForm";

const PATH = "/contact";
export const metadata = docMeta({
  title: "Contact CS2Police Support and Account Appeals",
  description: "Contact CS2Police for account help, an account appeal, a payment or refund, a privacy request, a correction or a press enquiry. You get a reference number.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Contact & support" eyebrow="Support" h1="Contact and support"
      lead={<p>Use this form for account help, appeals against a restriction or suspension, payment and refund questions, privacy requests, corrections and press enquiries. You will get a reference number straight away, and signed-in users can read staff replies on this page.</p>}
      aside={
        <>
          <section className="panel p-5" id="partnerships">
            <h2 className="display text-base font-semibold">Partnerships</h2>
            <p className="mt-2 text-sm text-mute">For sponsorships, creator collaborations, and community partnerships, email <a className="text-blue-2 underline" href={`mailto:${PARTNERSHIP_EMAIL}`}>{PARTNERSHIP_EMAIL}</a> or choose “Partnership enquiry” in the form.</p>
          </section>
          <Notice tone="warn" title="We cannot help with bans or reports">CS2Police is not Valve. We cannot ban or unban anyone, look up the result of a report, or pass anything to Valve. For Steam account or ban issues, use Steam Support.</Notice>
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Faster routes</h2>
            <ul className="mt-2 space-y-2 text-sm text-mute">
              <li><Link className="text-blue-2 underline underline-offset-2" href="/report-abuse">Report abuse</Link> — if the service is being used to target someone.</li>
              <li><Link className="text-blue-2 underline underline-offset-2" href="/security">Security</Link> — how to report a vulnerability.</li>
              <li><Link className="text-blue-2 underline underline-offset-2" href="/dashboard?tab=privacy" rel="nofollow">Dashboard → Privacy &amp; data</Link> — export or delete your data yourself.</li>
              <li><Link className="text-blue-2 underline underline-offset-2" href="/refund-policy">Payments &amp; refunds</Link> — what a refund request needs.</li>
            </ul>
          </div>
        </>
      }>
      <ContactForm />
      <div className="prose-cs mt-10">
        <h2>Account appeals</h2>
        <p>If report preparation or checkout was restricted on your account, or your account was suspended, choose <strong>“Account appeal”</strong>. Explain what happened in your own words. A suspended account cannot sign in, so include an email address and your SteamID64 so we can find the account. We review appeals against the <Link href="/acceptable-use">acceptable use policy</Link> and reply with the outcome.</p>
        <h2>What to include</h2>
        <ul>
          <li><strong>Payments and refunds:</strong> your order ID (it starts with <code>ORD-</code>) and, if you have it, the transaction ID from your wallet.</li>
          <li><strong>Cases:</strong> the case ID (it starts with <code>CSP-</code>). Do not paste your private notes unless they are needed.</li>
          <li><strong>Corrections:</strong> the page address and, ideally, a source for the correct information.</li>
        </ul>
        <h2>How replies work</h2>
        <p>Every request gets a reference such as <code>T-7KQ2M9XW</code>. If you were signed in when you sent it, replies from staff appear under “Your requests” on this page. If you were not signed in, we reply to the email address you gave. We are a small independent team and answer as quickly as we can; we do not promise a response time.</p>
      </div>
    </DocPage>
  );
}
