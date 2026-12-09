import type { Metadata } from "next";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { portfolioView, ALERTS_MAX, HOLDINGS_MAX, LIST_MAX } from "@/lib/skins/portfolio";
import { priceStatus } from "@/lib/prices";
import { Portfolio } from "./Portfolio";

export const metadata: Metadata = { title: "My skins: watchlist, wishlist, portfolio and price alerts", robots: { index: false, follow: false, nocache: true } };

export default async function Page() {
  const { user } = await pageUser("/skins/portfolio");
  const [view, ps] = await Promise.all([portfolioView(user.id), priceStatus()]);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">My skins</h1>
      <p className="mt-2 max-w-3xl text-mute">
        Watchlist, wishlist with target prices, your own portfolio records and price alerts. Only you can see this page. Current values use
        cached <a href="https://skinport.com/" target="_blank" rel="noopener nofollow" className="text-blue-2 underline underline-offset-2">Skinport</a> reference
        prices in USD: the suggested price (an estimate) or, when there is none, the lowest listing price. They are not offers and never a guarantee of what an item will sell for.
        {ps.asOf ? ` Prices as of ${ps.asOf.toISOString().slice(0, 16).replace("T", " ")} UTC${ps.stale ? " (stale)" : ""}.` : " Prices have not been loaded yet."}
      </p>
      <p className="mt-1 text-sm text-dim">Browse the <Link href="/skins" className="text-blue-2 underline underline-offset-2">skin</Link> and <Link href="/stickers" className="text-blue-2 underline underline-offset-2">sticker</Link> reference pages. Limits: {LIST_MAX} items per list, {HOLDINGS_MAX} portfolio entries, {ALERTS_MAX} alerts.</p>
      <Portfolio initial={view} emailReady={!!user.email && !!user.emailVerifiedAt && (user.notifyPrefs as { email?: unknown } | null)?.email !== false} limits={{ alerts: ALERTS_MAX }} />
    </div>
  );
}
