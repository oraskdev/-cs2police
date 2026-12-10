import { withAlternates } from "@/lib/i18n-seo";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Hub } from "@/components/skins/CatalogPages";

export const revalidate = 600;
type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : undefined);

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  // Filtered and paged views are useful for visitors but not as separate search results.
  const filtered = Object.keys(sp).length > 0;
  return withAlternates(pageMeta({ title: "CS2 Skins: Rarity, Collections, Float Ranges & Prices", description: "Every CS2 weapon skin, knife and glove: rarity, collection or case, float range and current Skinport prices per wear, with daily price history.", path: "/skins", noindex: filtered }), "/skins");
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return <Hub kind="skin" filters={{ q: one(sp.q), rarity: one(sp.rarity), group: one(sp.group), page: Number(one(sp.page)) || 1 }} />;
}
