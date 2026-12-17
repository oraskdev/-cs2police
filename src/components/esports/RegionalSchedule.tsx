import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { hubData, PANDASCORE_CREDIT } from "@/lib/esports/data";
import regions from "@/lib/esports/regions.json";
import { LOCALE_INFO, isPrefixedLocale } from "@/i18n/config";
import { JsonLd } from "@/components/JsonLd";
import { matchLd } from "@/lib/esports/ld";
import { abs, pageMeta } from "@/lib/seo";

const load = cache(() => hubData().catch(() => null));
type Region = typeof regions[number];
export const regionPath = (r: Region) => (r.locale === "en" ? "" : "/" + r.locale) + "/esports/schedule/" + r.slug;
function region(locale: string, country: string) {
  return regions.find((r) => r.locale === locale && r.slug === country) ?? notFound();
}
export async function regionMetadata(locale: string, country: string) {
  const r = region(locale, country);
  const data = await load();
  const meta = pageMeta({ title: r.title, description: r.intro, path: regionPath(r), noindex: locale !== "en" || !data?.upcoming.length });
  if (isPrefixedLocale(locale)) {
    meta.alternates = { canonical: regionPath(r) };
    meta.openGraph = { ...meta.openGraph, locale: LOCALE_INFO[locale].og };
  }
  return meta;
}

export async function RegionalSchedule({ locale, country }: { locale: string; country: string }) {
  const r = region(locale, country);
  const data = await load();
  const upcoming = (data?.upcoming ?? []).filter((m) => m.at);
  const clocks = r.zones.map((timeZone) => new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "short" }));
  return <article className="container-x py-10">
    <JsonLd data={{
      "@context": "https://schema.org", "@type": "CollectionPage",
      name: r.title, description: r.intro, inLanguage: locale, url: abs(regionPath(r)),
      about: upcoming.map(m => matchLd(m)).filter(Boolean),
    }} />
    <h1 className="text-3xl font-bold">{r.title}</h1>
    <p className="mt-4 max-w-3xl text-mute">{r.intro}</p>
      <PredictionLink locale={isPrefixedLocale(locale)?locale:"en"} />
    {upcoming.length ? <div className="mt-6 overflow-x-auto"><table className="w-full text-start">
      <thead><tr><th scope="col" className="p-2 text-start">CS2</th>{r.zones.map((zone) => <th scope="col" key={zone} className="p-2 text-start">{zone.split("/").pop()?.replaceAll("_", " ")}</th>)}</tr></thead>
      <tbody>{upcoming.map((m) => <tr className="border-t border-line" key={m.id}><th scope="row" className="p-2 text-start">
        {m.name}{m.tournament.slug && <Link className="block text-sm font-normal text-blue-2 underline" href={`/esports/tournaments/${m.tournament.slug}`}>{m.tournament.name}</Link>}
      </th>{clocks.map((clock,i) => <td key={r.zones[i]} className="p-2"><time dateTime={m.at!}>{clock.format(new Date(m.at!))}</time></td>)}</tr>)}</tbody>
    </table></div> : <p className="my-6">{r.empty}</p>}
    <p className="mt-5"><a href={PANDASCORE_CREDIT.url} className="text-blue-2 underline">{PANDASCORE_CREDIT.label}</a></p>
    <nav className="mt-8 flex flex-wrap gap-3">{regions.filter((one) => one.slug !== country).map((one) => <Link key={one.slug} hrefLang={one.locale} lang={one.locale} href={regionPath(one)} className="text-blue-2 underline">{one.name}</Link>)}</nav>
  </article>;
}
