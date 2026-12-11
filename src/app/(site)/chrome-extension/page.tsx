import { chromeStoreUrl } from "@/lib/chrome-store";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";

export const metadata = pageMeta({ path: "/chrome-extension", title: "CS2Police Chrome Extension for Steam Name Rewards", description: "Check your verified hours, skin credit and delivery status from Chrome. Open your CS2Police dashboard or use the Steam profile report helper." });

export default function ExtensionPage() {
  const store = chromeStoreUrl();
  return <div className="container-x max-w-2xl space-y-5 py-10">
    <Crumbs items={[{ name: "Home", href: "/" }, { name: "Chrome extension" }]} />
    <h1 className="text-4xl font-bold">CS2Police for Chrome</h1>
    <p>Check verified hours, pending skin credit and Steam delivery status from your toolbar. Open your full dashboard for watchlists, reports, training and account settings.</p>
    {store ? <a href={store} className="btn btn-primary">Add to Chrome</a> : <p>Chrome Web Store installation is coming soon. You can use your rewards dashboard today.</p>}
    <p className="text-sm text-mute">Opening the popup reads your reward summary from CS2Police with a read-only connection saved in this Chrome profile. Signing out on the website ends the connection. Steam profile access powers the report helper. You submit reports and accept trades yourself on Steam.</p>
    <details className="text-sm text-mute"><summary className="cursor-pointer">Desktop inventory helper · version 1.5</summary>
      <p className="mt-2">On the inventory checker, “Read with my Chrome helper” reads public items from Steam using your browser. To install this build manually on desktop Chrome, download and unzip the package, open chrome://extensions, turn on Developer mode, then choose Load unpacked and select the extracted folder.</p>
      <a className="mt-2 inline-block text-blue-2 underline" href="/downloads/cs2police-helper-1.5.0.zip" download>Download the desktop helper</a>
    </details>
    <Link href="/dashboard?tab=rewards" className="text-blue-2 underline">Open my rewards dashboard</Link>
    <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Chrome extension", path: "/chrome-extension" }])} />
  </div>;
}
