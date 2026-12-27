import { chromeStoreUrl } from "@/lib/chrome-store";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";

export const metadata = pageMeta({ path: "/chrome-extension", title: "Free CS2 Steam Report Helper for Chrome", description: "Prepare a CS2 report from a replay, fill Steam’s form with the free Chrome extension and review it before submitting. Check skin credit and rewards." });

export default function ExtensionPage() {
  const store = chromeStoreUrl();
  return <div className="container-x max-w-2xl space-y-5 py-10">
    <Crumbs items={[{ name: "Home", href: "/" }, { name: "Chrome extension" }]} />
    <h1 className="text-4xl font-bold">Free CS2 report helper for Chrome</h1>
    <p>The extension helps fill the report form on a Steam profile. You review the reason and evidence, then make the final submission on Steam.</p>
    <section className="panel space-y-4 p-5">
      <h2 className="text-xl font-bold">Start with a replay or a Steam profile</h2>
      <ol className="list-decimal space-y-2 pl-5">
        <li><Link className="text-blue-2 underline" href="/cs2-cheat-checker">Check a demo for free</Link> and review the exact rounds. Or <Link href="/report-now" className="text-blue-2 underline">prepare a report</Link> from a Steam profile.</li>
        <li>Confirm the player, edit the evidence and choose Fill Steam form with Chrome helper. Keep private information out of the text.</li>
        <li>Verify the account and Counter-Strike 2 in Steam. If Steam changes its form, copy your draft into the matching fields yourself.</li>
      </ol>
    </section>
    <p>Check verified hours, pending skin credit and Steam delivery status from your toolbar. Open your full dashboard for watchlists, reports, training and account settings.</p>
    {store ? <a href={store} className="btn btn-primary">Add to Chrome</a> : <p>Use the desktop download below to install the helper in Chrome.</p>}
    <p className="text-sm text-mute">Opening the popup reads your reward summary from CS2Police with a read-only connection saved in this Chrome profile. Signing out on the website ends the connection. Steam profile access powers the report helper. You submit reports and accept trades yourself on Steam.</p>
    <details open className="text-sm text-mute"><summary className="cursor-pointer">Install the report and inventory helper · version 1.5</summary>
      <p className="mt-2">On the inventory checker, “Read with my Chrome helper” reads public items from Steam using your browser. To install this build manually on desktop Chrome, download and unzip the package, open chrome://extensions, turn on Developer mode, then choose Load unpacked and select the extracted folder.</p>
      <a className="mt-2 inline-block text-blue-2 underline" href="/downloads/cs2police-helper-1.5.0.zip" download>Download Chrome helper (.zip)</a>
    </details>
    <section className="panel space-y-3 p-5">
      <h2 className="text-xl font-bold">If the Steam report form stays empty</h2>
      <p>Use the same desktop Chrome profile for CS2Police and Steam. Check that the extension is enabled in Chrome and that you are signed in on the Steam Community website. Reopen your draft and confirm the Steam profile before filling the form.</p>
      <p>If the account differs, stop and recheck the original match. If the form layout has changed, enter your evidence manually. Never send a second report just to test the extension.</p>
    </section>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "CS2Police Chrome report helper",
      applicationCategory: "BrowserApplication", operatingSystem: "Desktop Chrome", softwareVersion: "1.5.0",
      isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }} />
    <Link href="/dashboard?tab=rewards" className="text-blue-2 underline">Open my rewards dashboard</Link>
    <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Chrome extension", path: "/chrome-extension" }])} />
  </div>;
}
