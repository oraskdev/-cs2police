import { chromeStoreUrl } from "@/lib/chrome-store";
import Link from "next/link";
import { CopyButton } from "@/components/client-ui";
import { SaveSite } from "@/components/favorites/SaveSite";
import { getAuth } from "@/lib/session";
import { SUPPORTER_TAG } from "@/lib/supporter";
import { Crumbs } from "@/components/ui";
import { Share } from "@/components/Share";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { Pilot } from "@/components/name-rewards/Pilot";
import { Claim } from "./Claim";

export const dynamic = "force-dynamic";
export const metadata = pageMeta({ path: "/supporter", title: "Earn a CS2 Skin With Your Steam Name", ogTitle: "$1.68 in CS2 skin credit after 168 verified hours", description: "Earn $1.68 in CS2 skin credit for seven verified days with CS2Police.com in your Steam name. Check eligibility, Steam delivery and supporter practice downloads." });

export default async function SupporterPage() {
  const auth = await getAuth();
  const store = chromeStoreUrl();
  return <div className="container-x max-w-3xl space-y-6 py-10">
    <Crumbs items={[{ name: "Home", href: "/" }, { name: "Steam name perks" }]} />
    <h1 className="text-4xl font-bold">CS2 skin rewards for your Steam name</h1>
    <Pilot userId={auth?.user.id} />
    <Share title="Add CS2Police.com to your Steam name to earn CS2 skins every seven verified days" path="/supporter" />
    <h2 className="text-2xl font-bold">Supporter practice downloads</h2>
    <p>Keep your usual name and add <strong>{SUPPORTER_TAG}</strong> to unlock two downloads. You can claim them without entering a giveaway.</p>
    <ul className="list-disc space-y-2 ps-5">
      <li><strong>Local practice preset.</strong> Start a long practice round with instant buying anywhere and a full practice budget.</li>
      <li><strong>Personal training log.</strong> Export the last 30 days of your signed-in CS2Police drills with scores, times and durations in a spreadsheet.</li>
    </ul>
    <section className="panel space-y-4 p-5">
      <h2 className="text-2xl font-bold">Add the tag and claim your perks</h2>
      <p>For example, <span dir="ltr" className="mono">Alex | CS2Police.com</span>.</p>
      <div className="flex flex-wrap gap-3"><CopyButton value={SUPPORTER_TAG} label="Copy name tag" /><a className="btn btn-ghost btn-sm" href="https://steamcommunity.com/my/edit/info" target="_blank" rel="noopener noreferrer">Edit my Steam profile</a></div>
      <p className="text-sm text-mute">Add the tag to your Steam profile name and save it. CS2Police checks the public display name on the Steam account you sign in with.</p>
      <Claim signedIn={!!auth} />
    </section>
    {store && !auth && <a className="btn btn-primary" href={store}>Add to Chrome</a>}
    <Link className="text-sm text-blue-2 underline" href="/chrome-extension">About the CS2Police Chrome extension</Link>
    <SaveSite />
    <Link className="inline-block text-blue-2 underline" href="/giveaway">See the current giveaway and its entry rules</Link>
    <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Steam name perks", path: "/supporter" }])} />
  </div>;
}
