import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CATALOG_COPY } from "@/i18n/catalog";
import { isPrefixedLocale } from "@/i18n/config";
import { interpolate } from "@/i18n/t";
import { localizedMeta } from "@/lib/i18n-seo";
import { getCatalogItem, type CatalogKind } from "@/lib/skins/catalog";
import { Detail, Hub, detailData } from "./CatalogPages";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { requirePage } from "@/i18n/route";

export type CatalogParams = { params: Promise<{ locale: string; slug: string }> };
export type HubParams = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const load = cache(async (kind: CatalogKind, slug: string) => detailData(await getCatalogItem(kind, slug)));
const root = (kind: CatalogKind) => kind === "skin" ? "/skins" : "/stickers";

export async function hubMeta(kind: CatalogKind, props: HubParams): Promise<Metadata> {
  const path = root(kind);
  const locale = requirePage((await props.params).locale, path);
  const copy = CATALOG_COPY[locale];
  const metadata = await localizedMeta({ locale, path, title: kind === "skin" ? copy.skinTitle : copy.stickerTitle, description: kind === "skin" ? copy.skinIntro : copy.stickerIntro });
  if (Object.keys(await props.searchParams).length) metadata.robots = { index: false, follow: true };
  return metadata;
}

export async function catalogHub(kind: CatalogKind, props: HubParams) {
  const path = root(kind);
  const locale = requirePage((await props.params).locale, path);
  const sp = await props.searchParams;
  const one = (key: string) => typeof sp[key] === "string" ? sp[key].slice(0, 80) : undefined;
  return <><div className="container-x"><TranslationNotice locale={locale} path={path} /></div>
    <Hub kind={kind} locale={locale} filters={{ q: one("q"), rarity: one("rarity"), group: one("group"), page: Number(one("page")) || 1 }} /></>;
}

export async function catalogItemMeta(kind: CatalogKind, props: CatalogParams): Promise<Metadata> {
  const { locale, slug } = await props.params;
  if (!isPrefixedLocale(locale)) notFound();
  const data = await load(kind, slug);
  if (!data) notFound();
  const copy = CATALOG_COPY[locale];
  const path = `${root(kind)}/${slug}`;
  return localizedMeta({ locale, path, title: `${data.item.name} · ${copy.details}`, description: interpolate(copy.detailDesc, { item: data.item.name }) });
}

export async function catalogItem(kind: CatalogKind, props: CatalogParams) {
  const { locale, slug } = await props.params;
  if (!isPrefixedLocale(locale)) notFound();
  const d = await load(kind, slug);
  if (!d) notFound();
  return <Detail d={d} locale={locale} />;
}
