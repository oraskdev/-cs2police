import Link from "next/link";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import type { BoardIndex, BoardRow } from "@/lib/inventory";
import { ESTIMATE_LABEL, fmtUsd } from "@/tools/inventory/shared";
import { LeaderboardMembership } from "@/tools/inventory/LeaderboardMembership";

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const AVATAR_OK = /^https:\/\/avatars\.[a-z0-9.-]*steamstatic\.com\//;

/** Shared layout for the global, regional and country boards. Every row is a real public Steam account; nothing is invented. */
export function Board({ h1, lead, path, crumb, rows, total, index, current, minUsdCents }: { h1: string; lead: string; path: string; crumb?: string; rows: BoardRow[]; total: number; index: BoardIndex; current?: string; minUsdCents: number }) {
  const crumbs = crumb
    ? [{ name: "Home", href: "/" }, { name: "Inventory leaderboard", href: "/inventory-leaderboard" }, { name: crumb }]
    : [{ name: "Home", href: "/" }, { name: "Inventory leaderboard" }];
  const chip = (href: string, label: string, count: number, key: string) => (
    <li key={key}>
      <Link href={href} aria-current={current === key ? "page" : undefined} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${current === key ? "border-blue bg-[rgba(66,141,255,.14)] text-silver" : "border-line-2 text-mute hover:text-silver"}`}>
        {label}<span className="mono text-xs text-dim">{count.toLocaleString("en-US")}</span>
      </Link>
    </li>
  );
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={crumbs} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Skins &amp; economy</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{h1}</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{lead}</p>
        <p className="mt-4 rounded-xl border border-line-2 p-3 text-sm leading-relaxed text-silver">Built from public Steam profiles and public CS2 inventories. Values are estimates from Skinport listing prices. Not an offer, not a ranking of people — <a href="#remove" className="font-semibold text-blue-2 underline underline-offset-2">Remove my account</a>.</p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="lb-h" className="min-w-0">
          <h2 id="lb-h" className="text-2xl font-bold">{total === 0 ? "Leaderboard" : total > rows.length ? `Top ${rows.length} of ${total.toLocaleString("en-US")} listed inventories` : `${total.toLocaleString("en-US")} listed ${total === 1 ? "inventory" : "inventories"}`}</h2>
          {rows.length === 0 ? (
            <p className="panel mt-4 p-6 text-center text-mute">No inventories are listed yet. <Link href="/cs2-inventory-value" className="text-blue-2 underline underline-offset-2">Check your inventory</Link> and be the first.</p>
          ) : (
            <div className="table-wrap mt-4">
              <table className="table">
                <caption className="sr-only">{h1}</caption>
                <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Country</th><th scope="col" className="text-right">Estimated value</th><th scope="col" className="text-right">Items</th><th scope="col">Last updated</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.steamId}>
                      <td className="mono font-bold text-silver">{r.rank}</td>
                      <td className="min-w-[180px]">
                        <span className="flex items-center gap-2.5">
                          {r.avatarUrl && AVATAR_OK.test(r.avatarUrl) ? <img src={r.avatarUrl} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 shrink-0 rounded-md border border-line-2" /> : <span aria-hidden="true" className="h-8 w-8 shrink-0 rounded-md border border-line-2 bg-ink" />}
                          <a href={`https://steamcommunity.com/profiles/${r.steamId}`} target="_blank" rel="noopener nofollow" className="break-words font-semibold text-silver underline-offset-2 hover:underline">{r.personaName}</a>
                        </span>
                      </td>
                      <td className="whitespace-nowrap">{r.country ? <Link href={`/inventory-leaderboard/${r.country.toLowerCase()}`} className="text-blue-2 underline-offset-2 hover:underline"><span className="mono mr-1.5 rounded border border-line-2 px-1 text-xs text-mute">{r.country}</span>{r.countryName}</Link> : <span className="text-dim">Unknown</span>}</td>
                      <td className="mono whitespace-nowrap text-right font-semibold text-silver">{fmtUsd(r.totalUsdCents)}</td>
                      <td className="mono text-right">{r.itemCount.toLocaleString("en-US")}</td>
                      <td className="whitespace-nowrap text-mute">{fmtDay(r.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-sm leading-relaxed text-mute">{ESTIMATE_LABEL} Listed accounts are re-valued about once a day. An account disappears when its owner removes it, when its profile or inventory is no longer public, or when its value falls below the minimum.</p>
          <p className="mt-3 text-sm font-semibold text-silver">Prices: <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="text-blue-2 underline underline-offset-2">Skinport</a></p>

          {(index.regions.length > 0 || index.countries.length > 0) && (
            <nav aria-label="Leaderboards by region and country" className="mt-8">
              <h2 className="text-xl font-bold">By region</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {chip("/inventory-leaderboard", "Global", index.total, "global")}
                {index.regions.map((r) => chip(`/inventory-leaderboard/${r.slug}`, r.name, r.count, r.slug))}
              </ul>
              <h2 className="mt-6 text-xl font-bold">By country</h2>
              <ul className="mt-3 flex flex-wrap gap-2">{index.countries.map((c) => chip(`/inventory-leaderboard/${c.code.toLowerCase()}`, c.name, c.count, c.code.toLowerCase()))}</ul>
              {index.unknown > 0 && <p className="mt-3 text-sm text-dim">{index.unknown.toLocaleString("en-US")} listed {index.unknown === 1 ? "account has" : "accounts have"} no country on their Steam profile and appear only on the global board.</p>}
            </nav>
          )}
        </section>

        <aside className="min-w-0 space-y-4">
          <LeaderboardMembership />
          <div className="panel p-4 text-sm leading-relaxed text-mute sm:p-5">
            <p className="display text-lg font-semibold text-silver">How it works</p>
            <ul className="mt-2 grid gap-2">
              <li>An account is listed only while its Steam profile and its CS2 inventory are both public and its estimated value is at least {fmtUsd(minUsdCents)}.</li>
              <li>Accounts come from lookups made with our inventory tools and from public friend lists, read through the official Steam Web API. Only the name, avatar, country, value and item count are shown.</li>
              <li>The country is the one the owner set on the public Steam profile. We do not use IP addresses.</li>
              <li>Value is the sum of Skinport listing prices for marketable items. Items without a price and items that cannot be sold are not counted.</li>
              <li>Never share a password, Steam Guard code or API key with anyone who contacts you about your skins.</li>
            </ul>
            <p className="mt-3"><Link href="/cs2-inventory-value" className="text-blue-2 underline underline-offset-2">CS2 inventory value checker</Link> · <Link href="/cs2-inventory-lookup" className="text-blue-2 underline underline-offset-2">Inventory lookup</Link></p>
          </div>
        </aside>
      </div>
      <JsonLd data={breadcrumbLd(crumb ? [{ name: "Home", path: "/" }, { name: "Inventory leaderboard", path: "/inventory-leaderboard" }, { name: crumb, path }] : [{ name: "Home", path: "/" }, { name: "Inventory leaderboard", path }])} />
    </div>
  );
}
