import Link from "next/link";
import { Notice } from "@/components/ui";
import { DocPage, docMeta } from "../privacy/doc";
import { AbuseForm } from "./AbuseForm";

const PATH = "/report-abuse";
export const metadata = docMeta({
  title: "Report Abuse or Misuse of CS2Police",
  description: "Tell us if CS2Police is being used to harass, target or falsely report someone. No account needed. We remove abusive content and restrict users who misuse the service.",
  path: PATH,
});

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Report abuse" eyebrow="Safety" h1="Report abuse of CS2Police"
      lead={<p>If someone is using CS2Police to harass, target or falsely report a person — including you — tell us here. You do not need an account. We remove abusive content and restrict or suspend users who misuse the service.</p>}
      aside={
        <>
          <Notice tone="warn" title="This form is not for reporting cheaters">To report a player for cheating, use the in-game report or the Steam profile. Our <Link className="underline" href="/report-cs2-player">report assistant</Link> helps you prepare it. Reports sent here about cheating are not forwarded to Valve.</Notice>
          <Notice tone="danger" title="In danger?">If you are being threatened or are at risk of harm, contact your local emergency services or police first. We are a website, not an authority.</Notice>
        </>
      }>
      <AbuseForm />
      <div className="prose-cs mt-10">
        <h2>What counts as misuse</h2>
        <ul>
          <li><strong>Harassment and targeting.</strong> Using lookups, cases or watchlists to stalk, intimidate, shame or retaliate against someone; sharing case files or lookup results to accuse a named player.</li>
          <li><strong>Coordinated or mass reporting.</strong> Organising or joining a campaign to get many people to report one account, or using several accounts to do so.</li>
          <li><strong>False reports.</strong> Preparing reports known to be untrue, or reporting someone because of who they are rather than what they did in a match.</li>
          <li><strong>Private information.</strong> Putting someone’s real name, address, photos or social accounts into the service.</li>
          <li><strong>Impersonation.</strong> Pretending to be CS2Police, Valve, Steam Support or an authority — for example to scare someone or to phish for Steam credentials.</li>
          <li><strong>Automation and scraping.</strong> Bots or scripts that create cases, run lookups in bulk or collect data from the site.</li>
        </ul>
        <p>The full rules are in the <Link href="/acceptable-use">acceptable use policy</Link>.</p>

        <h2>What we do with your report</h2>
        <ol>
          <li>Your report goes to our safety queue with a reference number. If you are signed in, it is linked to your account so we can follow up; if not, it is anonymous unless you add an email address.</li>
          <li>Staff review what happened. To do this they may open the cases involved; that access is recorded in an audit log.</li>
          <li>Where the rules were broken we act: <strong>we remove abusive content and restrict abusive users</strong> — by removing cases, restricting report preparation or checkout, suspending the account, or closing it.</li>
          <li>The person reported is not told who reported them.</li>
        </ol>
        <p>We cannot always tell you the outcome, because that would mean disclosing information about someone else’s account. Users who are restricted can appeal through the <Link href="/contact">contact form</Link>.</p>

        <h2>What we cannot do</h2>
        <ul>
          <li>We cannot remove a ban, change a Steam profile or act on anything that happened on Steam, in-game or on another website. Report those to the platform concerned.</li>
          <li>We do not hold a public list of reported players, so there is nothing of that kind to be “removed from”. Cases are private to the user who prepared them, and you can ask us to review any that target you.</li>
          <li>We cannot identify who prepared a case to anyone other than where the law requires it.</li>
        </ul>

        <h2>If someone is misusing our name</h2>
        <p>CS2Police never asks for your Steam password, Steam Guard codes, API key or trade link, never sends “you have been reported” warnings, and never offers to remove a ban for payment. If you receive a message like that, it is a scam — choose “Impersonation” above and include the address or message.</p>
      </div>
    </DocPage>
  );
}
