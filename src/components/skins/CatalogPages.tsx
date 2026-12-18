import { viewerCopy } from "@/tools/viewer/copy";
import type { Locale } from "@/i18n/config";
import { CATALOG_COPY } from "@/i18n/catalog";
import { localizedPath } from "@/i18n/pages";
import { interpolate } from "@/i18n/t";
import Link from "next/link";
import type { SkinCatalogItem } from "@prisma/client";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { hubFacets, nearbyItems, isIndexable, itemPath, searchCatalog, variantPrices, type CatalogKind, type HubFilters, type VariantPrice } from "@/lib/skins/catalog";
import { MIN_CHART_DAYS, historyDayCounts, priceHistory } from "@/lib/skins/history";
import { priceStatus } from "@/lib/prices";
import { thumb } from "@/tools/research/shared";
import { ValueChart } from "./ValueChart";

const usd = (c: number, locale: Locale = "en") => (c / 100).toLocaleString(locale, { style: "currency", currency: "USD" });
const KIND = { skin: { plural: "Skins", base: "/skins", group: "Category" }, sticker: { plural: "Stickers", base: "/stickers", group: "Tournament" } } as const;

export function Credit({ asOf, locale = "en" }: { asOf: Date | null; locale?: Locale }) {
  const copy = CATALOG_COPY[locale];
  if (locale !== "en") return <p className="mt-8 text-xs text-dim">
    {copy.credit} <a href="https://github.com/ByMykel/CSGO-API" rel="noopener nofollow" className="underline">ByMykel/CSGO-API</a>.
    {" "}{copy.priceNote} <a href="https://skinport.com/" rel="noopener nofollow" className="underline">Skinport</a>
    {asOf && <> · {copy.updated} <time dateTime={asOf.toISOString()}>{asOf.toLocaleString(locale, { timeZone: "UTC" })} UTC</time></>}
  </p>;
  return (
    <p className="mt-8 text-xs text-dim">
      Item data: <a href="https://github.com/ByMykel/CSGO-API" target="_blank" rel="noopener nofollow" className="underline">ByMykel/CSGO-API</a> (MIT), generated from Counter-Strike 2 game files; item names and images © Valve.
      Prices: cached <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="underline">Skinport</a> public price list in USD{asOf ? `, as of ${asOf.toISOString().slice(0, 16).replace("T", " ")} UTC` : " (not loaded yet)"}.
      Listing prices are what sellers ask; the suggested price is Skinport&apos;s estimate. Neither is an offer or a prediction, and we never guarantee prices.
    </p>
  );
}

export async function Hub({ kind, filters, locale = "en" }: { kind: CatalogKind; filters: HubFilters; locale?: Locale }) {
  const copy = CATALOG_COPY[locale];
  const K = { base: localizedPath(locale, KIND[kind].base), plural: kind === "skin" ? copy.skins : copy.stickers, group: kind === "skin" ? copy.category : copy.tournament };
  const [res, facets, ps] = await Promise.all([searchCatalog(kind, filters), hubFacets(kind), priceStatus()]);
  const qs = (page: number) => { const p = new URLSearchParams(); if (filters.q) p.set("q", filters.q); if (filters.rarity) p.set("rarity", filters.rarity); if (filters.group) p.set("group", filters.group); if (page > 1) p.set("page", String(page)); const s = p.toString(); return s ? `${K.base}?${s}` : K.base; };
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: copy.home, href: localizedPath(locale, "/") }, { name: copy.tools, href: localizedPath(locale, "/tools/skin-intelligence") }, { name: K.plural }]} />
      <JsonLd data={breadcrumbLd([{ name: copy.home, path: localizedPath(locale, "/") }, { name: copy.tools, path: localizedPath(locale, "/tools/skin-intelligence") }, { name: K.plural, path: K.base }])} />
      <h1 className="mt-4 text-3xl font-bold md:text-[2.4rem]">{locale === "en" ? `CS2 ${K.plural.toLowerCase()} reference` : kind === "skin" ? copy.skinTitle : copy.stickerTitle}</h1>
      <p className="mt-2 max-w-3xl text-mute">
        {locale !== "en" ? (kind === "skin" ? copy.skinIntro : copy.stickerIntro) : kind === "skin"
          ? "Every Counter-Strike 2 weapon skin, knife and glove finish with its rarity, the collection or case it comes from, its float (wear) range and the current Skinport price for each wear. Search or filter, then open an item for the details and its price history."
          : "Every CS2 sticker with its rarity, tournament and capsule, and the current Skinport price where it is traded. Search or filter, then open a sticker for details and price history."}
      </p>
      <Link prefetch={false} className="btn btn-primary mt-4" href={localizedPath(locale, "/cs2-skin-viewer")}>{viewerCopy[locale].title} →</Link>
      <form className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px_200px_auto] sm:items-end" method="get" action={K.base} role="search">
        <div><label className="label" htmlFor="hub-q">{copy.search}</label><input id="hub-q" name="q" type="search" className="input w-full" defaultValue={filters.q ?? ""} placeholder={kind === "skin" ? "AK-47 | Redline" : "Katowice 2014"} maxLength={80} /></div>
        <div><label className="label" htmlFor="hub-r">{copy.rarity}</label><select id="hub-r" name="rarity" className="select w-full" defaultValue={filters.rarity ?? ""}><option value="">{copy.all}</option>{facets.rarities.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div><label className="label" htmlFor="hub-g">{K.group}</label><select id="hub-g" name="group" className="select w-full" defaultValue={filters.group ?? ""}><option value="">{copy.all}</option>{facets.groups.map((g) => <option key={g}>{g}</option>)}</select></div>
        <button className="btn btn-primary" type="submit">{copy.filter}</button>
      </form>
      <p className="mt-3 text-sm text-mute" role="status">{res.total.toLocaleString(locale)} {K.plural.toLowerCase()}{res.pages > 1 ? ` · ${interpolate(copy.page, { page: res.page, total: res.pages })}` : ""}</p>
      {res.total === 0 ? <div className="mt-4"><Notice title={copy.nothing}>{facets.rarities.length ? copy.noMatch : copy.unloaded}</Notice></div> : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {res.rows.map((r) => (
            <li key={r.slug} className="panel min-w-0 p-3">
              <Link prefetch={false} href={`${K.base}/${r.slug}`} className="block">
                {r.image ? <img src={thumb(r.image, 160)!} alt="" width={160} height={120} loading="lazy" className="mx-auto h-24 w-auto object-contain" /> : <div className="mx-auto h-24" aria-hidden="true" />}
                <p className="mt-2 break-words text-sm font-semibold text-silver">{r.name.replace(/^Sticker \| /, "")}</p>
              </Link>
              <p className="mt-1 text-xs"><span style={{ color: r.rarityColor ?? undefined }}>{r.rarity}</span>{r.group ? <span className="text-dim"> · {r.group}</span> : null}</p>
              <p className="mono mt-1 text-xs text-mute">{r.fromCents !== null ? interpolate(copy.from, { price: usd(r.fromCents, locale) }) : copy.noPrice}</p>
            </li>
          ))}
        </ul>
      )}
      {res.pages > 1 && (
        <nav className="mt-5 flex flex-wrap items-center gap-2" aria-label={copy.pages}>
          {res.page > 1 && <Link className="btn btn-ghost btn-sm" href={qs(res.page - 1)} rel="prev">{copy.previous}</Link>}
          {res.page < res.pages && <Link className="btn btn-ghost btn-sm" href={qs(res.page + 1)} rel="next">{copy.next}</Link>}
        </nav>
      )}
      <p className="mt-6 text-sm text-mute">{copy.related} · <Link href="/cs2-doppler-phase-checker" className="text-blue-2 underline underline-offset-2">{copy.doppler}</Link> · <Link href="/cs2-float-calculator" className="text-blue-2 underline underline-offset-2">{copy.floatTool}</Link> · <Link href="/cs2-inventory-value" className="text-blue-2 underline underline-offset-2">{copy.inventory}</Link> · <Link href="/skins/portfolio" className="text-blue-2 underline underline-offset-2">{copy.wishlist}</Link></p>
      <Credit asOf={ps.asOf} locale={locale} />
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
  const sticker = i.kind === "sticker";
  const name = i.name.replace(/^Sticker \| /, "");
  const category = sticker ? "CS2 sticker" : i.category?.toLowerCase() ?? "skin";
  const base = name + " – " + [i.rarity, category].filter(Boolean).join(" ");
  const source = sticker ? i.tournament ?? i.crates[0] : i.collections[0] ?? i.crates[0];
  const range = !sticker && i.minFloat !== null && i.maxFloat !== null ? ", float " + i.minFloat + "–" + i.maxFloat : "";
  const variants = [source && " from " + source + range, range, ""];
  const text = variants.filter((part) => part != null).map((part) => base + part + "." + price)
    .find((line) => line.length <= 165) ?? name + " – " + category + ".";
  if (text.length >= 100) return text;
  return text + (sticker ? " Check the artwork and compare similar stickers before buying." : " Compare available variants and check the item artwork.");
}

export async function Detail({ d, locale = "en" }: { d: DetailData; locale?: Locale }) {
  const copy = CATALOG_COPY[locale];
  const i = d.item;
  const K = { base: localizedPath(locale, KIND[i.kind as CatalogKind].base), plural: i.kind === "skin" ? copy.skins : copy.stickers };
  const ps = await priceStatus();
  const related = d.indexable && locale === "en" ? await nearbyItems(i).catch(() => []) : [];
  const display = i.kind === "sticker" ? i.name.replace(/^Sticker \| /, "") : i.name;
  const priced = d.variants.filter((v) => v.cents !== null || v.minCents !== null);
  const facts: [string, React.ReactNode][] = [];
  if (i.rarity) facts.push([copy.rarity, <span key="r" style={{ color: i.rarityColor ?? undefined }}>{i.rarity}</span>]);
  if (i.kind === "skin") {
    if (i.weapon) facts.push([copy.weapon, i.weapon]);
    if (i.category) facts.push([copy.type, i.category]);
    if (i.finish) facts.push([copy.finish, i.finish]);
    if (i.minFloat !== null && i.maxFloat !== null) facts.push([copy.range, <span key="f" className="mono">{i.minFloat.toFixed(2)} – {i.maxFloat.toFixed(2)}</span>]);
    if (i.wears.length) facts.push([copy.wear, i.wears.join(", ")]);
    facts.push(["StatTrak™", i.stattrak ? copy.yes : copy.no]);
    if (i.souvenir) facts.push(["Souvenir", copy.yes]);
    if (i.paintIndex) facts.push([copy.paint, <span key="p" className="mono">{i.paintIndex}</span>]);
    if (i.collections.length) facts.push([copy.collection, i.collections.join(", ")]);
    if (i.crates.length) facts.push([copy.found, i.crates.join(", ")]);
    if (i.phases.length) facts.push([copy.phases, i.phases.join(", ")]);
  } else {
    if (i.tournament) facts.push([copy.tournament, i.tournament]);
    if (i.stickerType) facts.push([copy.type, i.stickerType]);
    if (i.effect && i.effect !== "Other") facts.push([copy.finish, i.effect]);
    if (i.crates.length) facts.push([copy.capsule, i.crates.join(", ")]);
  }
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <JsonLd data={breadcrumbLd([{ name: copy.home, path: localizedPath(locale, "/") }, { name: K.plural, path: K.base }, { name: display, path: localizedPath(locale, itemPath(i)) }])} />
      <Crumbs items={[{ name: copy.home, href: localizedPath(locale, "/") }, { name: K.plural, href: K.base }, { name: display }]} />
      <div className="mt-5 grid gap-6 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="panel grid place-items-center p-4">
          {i.image ? <img src={thumb(i.image, 360)!} alt={display} width={320} height={240} className="h-auto max-h-64 w-full object-contain" /> : <p className="text-sm text-mute">{copy.noImage}</p>}
          {(i.kind === "skin" || (i.image && i.defIndex != null)) && <Link prefetch={false} className="btn btn-primary mt-2"
            href={localizedPath(locale,"/cs2-skin-viewer") + (i.kind === "skin" ? "#skin=" + i.slug : "#sticker=" + i.defIndex)}>{viewerCopy[locale].title} →</Link>}
        </div>
        <div className="min-w-0">
          <p className="eyebrow">CS2 · {i.kind === "skin" ? copy.skin : copy.sticker}</p>
          <h1 className="mt-1 break-words text-3xl font-bold md:text-[2.2rem]">{display}</h1>
          <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-dim">{k}</dt><dd className="break-words text-silver">{v}</dd></div>)}
          </dl>
          {i.minFloat !== null && i.maxFloat !== null && <p className="mt-3 text-xs text-mute">{locale === "en" ? <>Float is the wear value of an individual item (0 = pristine, 1 = most worn). This finish only exists between {i.minFloat.toFixed(2)} and {i.maxFloat.toFixed(2)}, which limits the wears it can have. Check a specific value with the</> : interpolate(copy.floatNote, { low: i.minFloat.toLocaleString(locale), high: i.maxFloat.toLocaleString(locale) })} <Link href="/cs2-float-calculator" className="text-blue-2 underline underline-offset-2">{copy.floatTool}</Link>.</p>}
          {i.phases.length > 0 && <p className="mt-2 text-xs text-mute">{locale === "en" ? "Doppler phases share one market name, so the prices below cover all phases. Identify a phase with the" : copy.phaseNote} <Link href="/cs2-doppler-phase-checker" className="text-blue-2 underline underline-offset-2">{copy.doppler}</Link>.</p>}
          {i.finish === "Case Hardened" && <p className="mt-2 text-xs text-mute">{locale === "en" ? "Case Hardened prices depend heavily on the pattern seed; these prices are for the typical item. See the" : copy.caseNote} <Link href="/cs2-case-hardened-pattern-database" className="text-blue-2 underline underline-offset-2">{copy.pattern}</Link>.</p>}
        </div>
      </div>

      <section className="mt-8" aria-labelledby="prices-h">
        <h2 id="prices-h" className="text-2xl font-bold">{copy.current}</h2>
        {priced.length === 0 ? <p className="mt-2 text-mute">{copy.noListings}</p> : (
          <div className="table-wrap relative mt-3">
            <table className="table">
              <caption className="sr-only">{copy.caption}</caption>
              <thead><tr><th scope="col">{copy.variant}</th><th scope="col" className="text-right">{copy.lowest}</th><th scope="col" className="text-right">{copy.suggested}</th><th scope="col" className="text-right">{copy.listings}</th></tr></thead>
              <tbody>
                {priced.map((v) => (
                  <tr key={v.name}>
                    <td>{v.page ? <a href={v.page} target="_blank" rel="noopener nofollow" className="text-silver underline-offset-2 hover:underline">{[v.quality !== "Normal" ? v.quality : null, v.wear].filter(Boolean).join(" ") || copy.standard}</a> : [v.quality !== "Normal" ? v.quality : null, v.wear].filter(Boolean).join(" ") || copy.standard}</td>
                    <td className="mono whitespace-nowrap text-right">{v.minCents !== null ? usd(v.minCents, locale) : "—"}</td>
                    <td className="mono whitespace-nowrap text-right">{v.suggestedCents !== null ? usd(v.suggestedCents, locale) : "—"}</td>
                    <td className="mono text-right">{v.quantity.toLocaleString(locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="hist-h">
        <h2 id="hist-h" className="text-2xl font-bold">{copy.history}</h2>
        {d.chart ? (
          <div className="panel mt-3 p-4">
            <p className="mb-2 text-sm text-mute">{d.chart.name} · {copy.historyNote}</p>
            <ValueChart locale={locale} labels={{ table: copy.chartTable, date: copy.date, value: copy.price }} label={`${d.chart.name} · ${copy.chart}`} points={d.chart.points.map((p) => ({ t: p.day, v: p.cents }))} />
          </div>
        ) : <p className="mt-2 text-mute">{locale === "en" ? <>We record one price per day for items above a minimum price and for any item someone follows (add it to your wishlist to start its history). A chart appears here once at least {MIN_CHART_DAYS} days have been recorded.</> : interpolate(copy.noHistory, { days: MIN_CHART_DAYS })}</p>}
      </section>

      {related.length > 0 && <nav aria-label="Compare items" className="mt-8">
        <h2 className="text-xl font-bold">Compare similar {K.plural.toLowerCase()}</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">{related.map((x) => (
          <li key={x.slug}><Link prefetch={false} className="panel panel-hover block p-3 text-blue-2" href={itemPath({ kind: i.kind, slug: x.slug })}>{x.name}</Link></li>
        ))}</ul>
      </nav>}
      <section className="mt-8 flex flex-wrap gap-2">
        <Link href="/skins/portfolio#wishlist" className="btn btn-ghost" rel="nofollow">{copy.wishlist}</Link>
        <Link href={K.base} className="btn btn-ghost">{locale === "en" ? `All ${K.plural.toLowerCase()}` : copy.allItems}</Link>
      </section>
      <Credit asOf={ps.asOf} locale={locale} />
    </div>
  );
}
