import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { Crumbs } from "@/components/ui";

export const metadata = pageMeta({ path: "/chrome-extension", title: "CS2Police Chrome Extension for Steam Name Rewards", description: "Check your verified hours, skin credit and delivery status from Chrome. Open your CS2Police dashboard or use the Steam profile report helper." });

export default function ExtensionPage() {
  const id = process.env.CHROME_WEB_STORE_ID;
  const store = id && /^[a-p]{32}$/.test(id) ? "https://chromewebstore.google.com/detail/" + id : null;
  return <div className="container-x max-w-2xl space-y-5 py-10">
    <Crumbs items={[{ name: "Home", href: "/" }, { name: "Chrome extension" }]} />
    <h1 className="text-4xl font-bold">CS2Police for Chrome</h1>
    <p>Check verified hours, pending skin credit and Steam delivery status from your toolbar. Open your full dashboard for watchlists, reports, training and account settings.</p>
    {store ? <a href={store} className="btn btn-primary">Add to Chrome</a> : <section className="panel space-y-3 p-5">
      <h2 className="text-xl font-bold">Install on desktop Chrome</h2>
      <a className="btn btn-primary" href="/downloads/cs2police-chrome-1.4.0.zip" download>Download extension 1.4.0 (.zip)</a>
      <ol className="list-decimal space-y-2 ps-5">
        <li>Extract the ZIP into a folder you can keep on your computer.</li>
        <li>Open <code>chrome://extensions</code> and turn on <strong>Developer mode</strong>.</li>
        <li>Choose <strong>Load unpacked</strong> and select the folder containing <code>manifest.json</code>.</li>
      </ol></section>}
    <p>Sign in on CS2Police in the same Chrome profile. Pin CS2Police from the Extensions menu and click its icon to see your latest balance. Your hours are checked on the server, even when Chrome is closed.</p>
    <p className="text-sm text-mute">Opening the popup reads your reward summary from CS2Police using your existing session. Steam profile access powers the report helper. You submit reports and accept trades yourself on Steam.</p>
    <a href="/dashboard?tab=rewards" className="text-blue-2 underline">Open rewards in the browser</a>
    <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Chrome extension", path: "/chrome-extension" }])} />
  </div>;
}
