import Link from "next/link";
import { pageMeta, breadcrumbLd, faqLd } from "@/lib/seo";
import { env } from "@/lib/env";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ShortcutDemo } from "@/components/ShortcutDemo";

export const revalidate = 3600;
const PATH = "/rp";

/** The typed-in shortcut. With SHORTCUT_HOST set (e.g. rpsteamcommunity.com) the page teaches the prefix; otherwise the domain swap. */
function shortcut() {
  const main = new URL(env.origin).host;
  const host = env.shortcutHost;
  const prefix = host && host.endsWith("steamcommunity.com") && host !== "steamcommunity.com" ? host.slice(0, -"steamcommunity.com".length) : null;
  return { main, host: host ?? main, prefix };
}

export function generateMetadata() {
  const s = shortcut();
  return pageMeta({
    title: s.prefix ? `Add "${s.prefix}" to Any Steam Link to Report a CS2 Player` : "Report a Steam Profile From Its Link: URL Shortcut",
    description: s.prefix
      ? `Type ${s.prefix} before steamcommunity.com in any Steam profile link to open a CS2 report form for that player on CS2Police. Free, no install.`
      : `Swap steamcommunity.com for ${s.main} in any Steam profile link to open a CS2 report form for that player. Free, no install.`,
    path: PATH,
  });
}

export default function ShortcutPage() {
  const s = shortcut();
  const how = s.prefix ? `type ${s.prefix} in front of steamcommunity.com` : `replace steamcommunity.com with ${s.main}`;
  const faq = [
    { q: "What does the shortcut do?", a: `It opens the CS2Police report page with the profile link filled in. Check the account, choose a reason and prepare your private draft. You submit the report yourself in Steam or CS2.` },
    { q: "Does it submit a report for me?", a: "No. Steam only accepts reports from your own account. CS2Police prepares the report text and opens the player's official Steam profile; you press Submit there. No outcome is promised." },
    { q: "Is it safe? Will it ask for my Steam password?", a: `The shortcut never asks for a password, Steam Guard code or trade link. The address only redirects to the report page on ${s.main}. If you choose to save a case, sign-in happens on Steam's own website.` },
    { q: "Which links work?", a: "Any Steam Community profile link: steamcommunity.com/id/name or steamcommunity.com/profiles/ followed by the 17-digit SteamID64." },
    { q: "Is this an official Steam or Valve address?", a: `No. ${s.host === s.main ? "CS2Police" : `${s.host} belongs to CS2Police and`} is independent and not affiliated with Valve or Steam.` },
  ];
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <JsonLd data={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Report shortcut", path: PATH }]), faqLd(faq)]} />
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Report shortcut" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Fastest way to report</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">{s.prefix ? <>Add <span className="text-blue-2">{s.prefix}</span> to any Steam link to report a player</> : "Report a player straight from their Steam link"}</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Looking at a cheater’s Steam profile? In the address bar, {how} and press Enter. The report for that player opens on CS2Police, ready for you to verify the account.</p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="panel p-5">
          <h2 className="text-xl font-bold">How it looks</h2>
          <p className="mt-3 text-sm text-dim">Steam profile</p>
          <p className="mono break-all text-silver">steamcommunity.com/id/example</p>
          <p className="mt-3 text-sm text-dim">Becomes</p>
          <p className="mono break-all text-lg text-silver">{s.prefix ? <><mark className="rounded bg-[rgba(66,141,255,.25)] px-0.5 text-silver">{s.prefix}</mark>steamcommunity.com</> : <mark className="rounded bg-[rgba(66,141,255,.25)] px-0.5 text-silver">{s.main}</mark>}/id/example</p>
          <ol className="mt-5 list-decimal space-y-2 pl-5 text-[#cdd8ea] marker:text-blue-2">
            <li>Open the player’s Steam profile in your browser.</li>
            <li>Click the address bar and {how}.</li>
            <li>Press Enter. Confirm the account, choose a reason and prepare the draft. Select <strong>Open Steam profile</strong>.</li>
          </ol>
        </div>
        <ShortcutDemo host={s.host} prefix={s.prefix} />
      </div>

      <div className="mt-6 max-w-3xl">
        <Notice title="What happens next">The shortcut loads the player on our <Link className="text-blue-2 underline underline-offset-2" href="/report-now">report page</Link>. Submit your own report on Steam. Save a private case for free when signed in. Enhanced Report adds a downloadable summary and monitoring of public Steam ban records.</Notice>
      </div>

      <section className="mt-10 max-w-3xl" aria-labelledby="sc-also">
        <h2 id="sc-also" className="text-2xl font-bold">Also works</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[#cdd8ea] marker:text-blue-2">
          {s.prefix && <li>Replace <span className="mono">steamcommunity.com</span> with <span className="mono">{s.main}</span> in the link: same result.</li>}
          <li>Paste the link into the box on the <Link className="text-blue-2 underline underline-offset-2" href="/">homepage</Link> or the <Link className="text-blue-2 underline underline-offset-2" href="/report-now">report page</Link>.</li>
          <li>Only want the facts first? Use the <Link className="text-blue-2 underline underline-offset-2" href="/steam-profile-checker">Steam profile checker</Link> or the <Link className="text-blue-2 underline underline-offset-2" href="/vac-ban-checker">VAC ban checker</Link>.</li>
        </ul>
      </section>

      <section className="mt-10 max-w-3xl" aria-labelledby="sc-faq">
        <h2 id="sc-faq" className="text-2xl font-bold">Questions</h2>
        <dl className="mt-4 space-y-5">
          {faq.map((f) => <div key={f.q}><dt className="font-semibold text-silver">{f.q}</dt><dd className="mt-1 text-[#cdd8ea]">{f.a}</dd></div>)}
        </dl>
      </section>
    </div>
  );
}
