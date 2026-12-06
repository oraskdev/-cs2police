import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMeta } from "@/lib/seo";
import { flag, getSetting } from "@/lib/settings";
import { INDEX_MIN_ENTRIES, boardIndex, getBoard, resolveBoard } from "@/lib/inventory";
import { Board } from "../Board";

export const revalidate = 300;

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  const b = await resolveBoard(code).catch(() => null);
  if (!b) return { title: "Page not found", robots: { index: false, follow: false } };
  return pageMeta({
    title: `Most Valuable CS2 Inventories in ${b.name}`,
    description: `The most valuable public CS2 inventories in ${b.name}, ranked by estimated value from Skinport listing prices in USD. Owners can remove their account.`,
    path: `/inventory-leaderboard/${code}`,
    noindex: b.count < INDEX_MIN_ENTRIES,
  });
}

export default async function InventoryLeaderboardScope({ params }: Params) {
  const { code } = await params;
  if (!(await flag("flag.inventory_lookup"))) notFound();
  // Only a lowercase country code or region slug that currently has at least one entry exists as a page.
  const b = await resolveBoard(code).catch(() => null);
  if (!b) notFound();
  const [board, index] = await Promise.all([getBoard(b.scope), boardIndex()]);
  return (
    <Board
      h1={`Most valuable CS2 inventories in ${b.name}`}
      lead={`Public CS2 inventories in ${b.name}, ranked by estimated value. ${b.scope.kind === "country" ? "The country comes from each public Steam profile." : "Regions group the countries shown on public Steam profiles."}`}
      minUsdCents={await getSetting("inventory.min_value_cents")} path={`/inventory-leaderboard/${code}`} crumb={b.name} rows={board.rows} total={board.total} index={index} current={code}
    />
  );
}
