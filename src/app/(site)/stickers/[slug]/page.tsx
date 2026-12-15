import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { detailTitle, pageMeta } from "@/lib/seo";
import { getCatalogItem } from "@/lib/skins/catalog";
import { Detail, describeItem, detailData } from "@/components/skins/CatalogPages";

export const revalidate = 1800;

const load = cache(async (slug: string) => detailData(await getCatalogItem("sticker", slug)));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await load((await params).slug);
  if (!d) return { title: "Page not found", robots: { index: false, follow: false } };
  return pageMeta({ title: detailTitle(d.item.name.replace(/^Sticker \| /, ""), " – CS2 Sticker Price & Details", " – CS2 Sticker Price", " – CS2 Sticker", " – CS2"), description: describeItem(d), path: `/stickers/${d.item.slug.replace(/^sticker:/, "")}`, noindex: !d.indexable });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const d = await load((await params).slug);
  if (!d) notFound();
  return <Detail d={d} />;
}
