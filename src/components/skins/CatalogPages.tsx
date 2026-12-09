import Link from "next/link";
import type { SkinCatalogItem } from "@prisma/client";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { hubFacets, isIndexable, itemPath, searchCatalog, variantPrices, type CatalogKind, type HubFilters, type VariantPrice } from "@/lib/skins/catalog";
import { MIN_CHART_DAYS, historyDayCounts, priceHistory } from "@/lib/skins/history";
import { priceStatus } from "@/lib/prices";
import { thumb } from "@/tools/research/shared";
import { ValueChart } from "./ValueChart";

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const KIND = { skin: { plural: "Skins", base: "/skins", group: "Category" }, sticker: { plural: "Stickers", base: "/stickers", group: "Tournament" } } as const;

export function Credit({ asOf }: { asOf: Date | null }) {
  return (
    <p className="mt-8 text-xs text-dim">
      Item data: <a href="https://github.com/ByMykel/CSGO-API" target="_blank" rel="noopener nofollow" className="underline">ByMykel/CSGO-API</a> (MIT), generated from Counter-Strike 2 game files; item names and images © Valve.
      Prices: cached <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="underline">Skinport</a> public price list in USD{asOf ? `, as of ${asOf.toISOString().slice(0, 16).replace("T", " ")} UTC` : " (not loaded yet)"}.
      Listing prices are what sellers ask; the suggested price is Skinport&apos;s estimate. Neither is an offer or a prediction, and we never guarantee prices.
    </p>
  );
}

export async function Hub({ kind, filters }: { kind: CatalogKind; filters: HubFilters }) {
  const K = KIND[kind];
  const [res, facets, ps] = await Promise.all([searchCatalog(kind, filters), hubFacets(kind), priceStatus()]);
  const qs = (page: number) => { const p = new URLSearchParams(); if (filters.q) p.set("q", filters.q); if (filters.rarity) p.set("rarity", filters.rarity); if (filters.group) p.set("group", filters.group); if (page > 1) p.set("page", String(page)); const s = p.toString(); return s ? `${K.base}?${s}` : K.base; };
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Skin tools", href: "/tools/skin-intelligence" }, { name: K.plural }]} />
      <h1 className="mt-4 text-3xl font-bold md:text-[2.4rem]">CS2 {K.plural.toLowerCase()} reference</h1>
      <p className="mt-2 max-w-3xl text-mute">
        {kind === "skin"
          ? "Every Counter-Strike 2 weapon skin, knife and glove finish with its rarity, the collection or case it comes from, its float (wear) range and the current Skinport price for each wear. Search or filter, then open an item for the details and its price history."
          : "Every CS2 sticker with its rarity, tournament and capsule, and the current Skinport price where it is traded. Search or filter, then open a sticker for details and price history."}
      </p>
      <form className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px_200px_auto] sm:items-end" method="get" action={K.base} role="search">
        <div><label className="label" htmlFor="hub-q">Search</label><input id="hub-q" name="q" type="search" className="input w-full" defaultValue={filters.q ?? ""} placeholder={kind === "skin" ? "AK-47 | Redline" : "Katowice 2014"} maxLength={80} /></div>
        <div><label className="label" htmlFor="hub-r">Rarity</label><select id="hub-r" name="rarity" className="select w-full" defaultValue={filters.rarity ?? ""}><option value="">All</option>{facets.rarities.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div><label className="label" htmlFor="hub-g">{K.group}</label><select id="hub-g" name="group" className="select w-full" defaultValue={filters.group ?? ""}><option value="">All</option>{facets.groups.map((g) => <option key={g}>{g}</option>)}</select></div>
        <button className="btn btn-primary" type="submit">Filter</button>
      </form>
      <p className="mt-3 text-sm text-mute" role="status">{res.total.toLocaleString("en-US")} {K.plural.toLowerCase()}{res.pages > 1 ? ` · page ${res.page} of ${res.pages}` : ""}</p>
      {res.total === 0 ? <div className="mt-4"><Notice title="Nothing found">{facets.rarities.length ? "No item matches these filters." : "The catalogue has not been imported yet. It loads automatically within a day of deployment."}</Notice></div> : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {res.rows.map((r) => (
            <li key={r.slug} className="panel min-w-0 p-3">
              <Link href={`${K.base}/${r.slug}`} className="block">
                {r.image ? <img src={thumb(r.image, 160)!} alt="" width={160} height={120} loading="lazy" className="mx-auto h-24 w-auto object-contain" /> : <div className="mx-auto h-24" aria-hidden="true" />}
                <p className="mt-2 break-words text-sm font-semibold text-silver">{r.name.replace(/^Sticker \| /, "")}</p>
              </Link>
              <p className="mt-1 text-xs"><span style={{ color: r.rarityColor ?? undefined }}>{r.rarity}</span>{r.group ? <span className="text-dim"> · {r.group}</span> : null}</p>
              <p className="mono mt-1 text-xs text-mute">{r.fromCents !== null ? `from ${usd(r.fromCents)}` : "no current price"}</p>
            </li>
          ))}
        </ul>
      )}
      {res.pages > 1 && (
        <nav className="mt-5 flex flex-wrap items-center gap-2" aria-label="Pages">
          {res.page > 1 && <Link className="btn btn-ghost btn-sm" href={qs(res.page - 1)} rel="prev">Previous</Link>}
          {res.page < res.pages && <Link className="btn btn-ghost btn-sm" href={qs(res.page + 1)} rel="next">Next</Link>}
        </nav>
      )}
      <p className="mt-6 text-sm text-mute">Related: <Link href="/cs2-doppler-phase-checker" className="text-blue-2 underline underline-offset-2">Doppler phase checker</Link> · <Link href="/cs2-float-calculator" className="text-blue-2 underline underline-offset-2">float calculator</Link> · <Link href="/cs2-inventory-value" className="text-blue-2 underline underline-offset-2">inventory value</Link> · <Link href="/skins/portfolio" className="text-blue-2 underline underline-offset-2">my wishlist and price alerts</Link></p>
      <Credit asOf={ps.asOf} />
    </div>
  );
}

export type DetailData = { item: SkinCatalogItem; variants: VariantPrice[]; priced: boolean; indexable: boolean; chart: { name: string; points: { day: string; cents: number }[] } | null };

/** Everything a detail page needs; null when the page should not exist. */
export async function detailData(item: SkinCatalogItem | null): Promise<DetailData | null> {
  if (!item) return null;
  const variants = await variantPrices(item);
  const priced = variants.some((v) => v.cents !== null);
  if (!item.image && !priced) return null;
  // Chart: the most-listed priced variant, once it has at least MIN_CHART_DAYS recorded days.
  const ranked = variants.filter((v) => v.cents !== null).sort((a, b) => b.quantity - a.quantity);
  const counts = await historyDayCounts(ranked.map((v) => v.name));
  const pick = ranked.find((v) => (counts.get(v.name) ?? 0) >= MIN_CHART_DAYS);
  const chart = pick ? { name: pick.name, points: (await priceHistory(pick.name)).map((p) => ({ day: p.day, cents: p.cents })) } : null;
  return { item, variants, priced, indexable: isIndexable(item, priced), chart };
}

export function describeItem(d: DetailData): string {
  const i = d.item;
  const low = d.variants.filter((v) => v.cents !== null).sort((a, b) => a.cents! - b.cents!)[0];
  const price = low ? ` Current Skinport price from ${usd(low.cents!)}.` : "";
  if (i.kind === "sticker") return `${i.name.replace(/^Sticker \| /, "")}: ${i.rarity ?? ""} CS2 sticker${i.tournament ? ` from ${i.tournament}` : ""}${i.crates[0] ? ` (${i.crates[0]})` : ""}.${price}`.slice(0, 160);
  const src = [...i.collections, ...i.crates][0];
  return `${i.name}: ${i.rarity ?? ""} ${i.category?.toLowerCase() ?? "skin"}${src ? ` from ${src}` : ""}${i.minFloat !== null && i.maxFloat !== null ? `, float ${i.minFloat}–${i.maxFloat}` : ""}.${price}`.slice(0, 160);
}

export async function Detail({ d }: { d: DetailData }) {
  const i = d.item;
  const K = KIND[i.kind as CatalogKind];
  const ps = await priceStatus();
  const display = i.kind === "sticker" ? i.name.replace(/^Sticker \| /, "") : i.name;
  const priced = d.variants.filter((v) => v.cents !== null || v.minCents !== null);
  const facts: [string, React.ReactNode][] = [];
  if (i.rarity) facts.push(["Rarity", <span key="r" style={{ color: i.rarityColor ?? undefined }}>{i.rarity}</span>]);
  if (i.kind === "skin") {
    if (i.weapon) facts.push(["Weapon", i.weapon]);
    if (i.category) facts.push(["Type", i.category]);
    if (i.finish) facts.push(["Finish", i.finish]);
    if (i.minFloat !== null && i.maxFloat !== null) facts.push(["Float range", <span key="f" className="mono">{i.minFloat.toFixed(2)} – {i.maxFloat.toFixed(2)}</span>]);
    if (i.wears.length) facts.push(["Wears", i.wears.join(", ")]);
    facts.push(["StatTrak™", i.stattrak ? "Available" : "No"]);
    if (i.souvenir) facts.push(["Souvenir", "Available"]);
    if (i.paintIndex) facts.push(["Paint index", <span key="p" className="mono">{i.paintIndex}</span>]);
    if (i.collections.length) facts.push(["Collection", i.collections.join(", ")]);
    if (i.crates.length) facts.push(["Found in", i.crates.join(", ")]);
    if (i.phases.length) facts.push(["Phases", i.phases.join(", ")]);
  } else {
    if (i.tournament) facts.push(["Tournament", i.tournament]);
    if (i.stickerType) facts.push(["Type", i.stickerType]);
    if (i.effect && i.effect !== "Other") facts.push(["Finish", i.effect]);
    if (i.crates.length) facts.push(["Capsule / collection", i.crates.join(", ")]);
  }
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: K.plural, path: K.base }, { name: display, path: itemPath(i) }])} />
      <Crumbs items={[{ name: "Home", href: "/" }, { name: K.plural, href: K.base }, { name: display }]} />
      <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="panel grid place-items-center p-4">
          {i.image ? <img src={thumb(i.image, 360)!} alt={display} width={320} height={240} className="h-auto max-h-64 w-full object-contain" /> : <p className="text-sm text-mute">No image in the game data.</p>}
        </div>
        <div className="min-w-0">
          <p className="eyebrow">CS2 {i.kind}</p>
          <h1 className="mt-1 break-words text-3xl font-bold md:text-[2.2rem]">{display}</h1>
          <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-dim">{k}</dt><dd className="break-words text-silver">{v}</dd></div>)}
          </dl>
          {i.minFloat !== null && i.maxFloat !== null && <p className="mt-3 text-xs text-mute">Float is the wear value of an individual item (0 = pristine, 1 = most worn). This finish only exists between {i.minFloat.toFixed(2)} and {i.maxFloat.toFixed(2)}, which limits the wears it can have. Check a specific value with the <Link href="/cs2-float-calculator" className="text-blue-2 underline underline-offset-2">float calculator</Link>.</p>}
          {i.phases.length > 0 && <p className="mt-2 text-xs text-mute">Doppler phases share one market name, so the prices below cover all phases. Identify a phase with the <Link href="/cs2-doppler-phase-checker" className="text-blue-2 underline underline-offset-2">Doppler phase checker</Link>.</p>}
          {i.finish === "Case Hardened" && <p className="mt-2 text-xs text-mute">Case Hardened prices depend heavily on the pattern seed; these prices are for the typical item. See the <Link href="/cs2-case-hardened-pattern-database" className="text-blue-2 underline underline-offset-2">Case Hardened pattern page</Link>.</p>}
        </div>
      </div>

      <section className="mt-8" aria-labelledby="prices-h">
        <h2 id="prices-h" className="text-2xl font-bold">Current prices</h2>
        {priced.length === 0 ? <p className="mt-2 text-mute">Skinport has no current listing for this item, so no price is shown.</p> : (
          <div className="table-wrap relative mt-3">
            <table className="table">
              <caption className="sr-only">Skinport prices in USD per variant</caption>
              <thead><tr><th scope="col">Variant</th><th scope="col" className="text-right">Lowest listing</th><th scope="col" className="text-right">Suggested (estimate)</th><th scope="col" className="text-right">Listings</th></tr></thead>
              <tbody>
                {priced.map((v) => (
                  <tr key={v.name}>
                    <td>{v.page ? <a href={v.page} target="_blank" rel="noopener nofollow" className="text-silver underline-offset-2 hover:underline">{[v.quality !== "Normal" ? v.quality : null, v.wear].filter(Boolean).join(" ") || "Standard"}</a> : [v.quality !== "Normal" ? v.quality : null, v.wear].filter(Boolean).join(" ") || "Standard"}</td>
                    <td className="mono whitespace-nowrap text-right">{v.minCents !== null ? usd(v.minCents) : "—"}</td>
                    <td className="mono whitespace-nowrap text-right">{v.suggestedCents !== null ? usd(v.suggestedCents) : "—"}</td>
                    <td className="mono text-right">{v.quantity.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="hist-h">
        <h2 id="hist-h" className="text-2xl font-bold">Price history</h2>
        {d.chart ? (
          <div className="panel mt-3 p-4">
            <p className="mb-2 text-sm text-mute">{d.chart.name}: one point per day (Skinport suggested price, or the lowest listing when there is none).</p>
            <ValueChart label={`${d.chart.name} daily price (USD)`} points={d.chart.points.map((p) => ({ t: p.day, v: p.cents }))} />
          </div>
        ) : <p className="mt-2 text-mute">We record one price per day for items above a minimum price and for any item someone follows (add it to your wishlist to start its history). A chart appears here once at least {MIN_CHART_DAYS} days have been recorded.</p>}
      </section>

      <section className="mt-8 flex flex-wrap gap-2">
        <Link href="/skins/portfolio#wishlist" className="btn btn-ghost" rel="nofollow">Add to my wishlist or set an alert</Link>
        <Link href={K.base} className="btn btn-ghost">All {K.plural.toLowerCase()}</Link>
      </section>
      <Credit asOf={ps.asOf} />
    </div>
  );
}
