import { withAlternates } from "@/lib/i18n-seo";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Hub } from "@/components/skins/CatalogPages";

export const revalidate = 600;
type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : undefined);

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  return withAlternates(pageMeta({ title: "CS2 Stickers: Tournaments, Capsules & Prices", description: "Search every CS2 sticker by name, rarity and tournament, with capsule, finish and current Skinport prices, plus daily price history.", path: "/stickers", noindex: Object.keys(sp).length > 0 }), "/stickers");
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return <Hub kind="sticker" filters={{ q: one(sp.q), rarity: one(sp.rarity), group: one(sp.group), page: Number(one(sp.page)) || 1 }} />;
}
