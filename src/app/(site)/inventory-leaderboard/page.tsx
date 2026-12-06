import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMeta } from "@/lib/seo";
import { flag, getSetting } from "@/lib/settings";
import { INDEX_MIN_ENTRIES, boardIndex, getBoard, type BoardIndex } from "@/lib/inventory";
import { Board } from "./Board";

export const revalidate = 300;

const EMPTY: BoardIndex = { total: 0, unknown: 0, countries: [], regions: [] };
const PATH = "/inventory-leaderboard";

export async function generateMetadata(): Promise<Metadata> {
  const idx = await boardIndex().catch(() => EMPTY);
  return pageMeta({
    title: "CS2 Inventory Leaderboard: Most Valuable Inventories",
    description: "The most valuable public CS2 inventories, globally and by country and region. Values are estimates from Skinport listing prices in USD.",
    path: PATH,
    noindex: idx.total < INDEX_MIN_ENTRIES,
  });
}

export default async function InventoryLeaderboard() {
  if (!(await flag("flag.inventory_lookup"))) notFound();
  const [board, index] = await Promise.all([getBoard({ kind: "global" }).catch(() => ({ rows: [], total: 0 })), boardIndex().catch(() => EMPTY)]);
  return (
    <Board
      h1="CS2 inventory leaderboard"
      lead="The most valuable public CS2 inventories we have valued, globally and by country and region. Any account owner can remove their account at any time."
      minUsdCents={await getSetting("inventory.min_value_cents")} path={PATH} rows={board.rows} total={board.total} index={index} current="global"
    />
  );
}
