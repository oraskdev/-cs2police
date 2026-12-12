import Link from "next/link";
import { flag } from "@/lib/settings";
import { isSteamId64 } from "@/lib/steam/ids";
import { valueInventory } from "@/lib/inventory";
import { fmtUsd } from "@/tools/inventory/shared";

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export async function ConnectedInventory({ steamId }: { steamId: string }) {
  if (!isSteamId64(steamId) || !(await flag("flag.inventory_lookup"))) return null;
  const inventory = await valueInventory(steamId).catch(() => null);
  const href = `/cs2-inventory-value?q=${steamId}`;

  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="account-inventory-h">
      <h2 id="account-inventory-h" className="text-xl font-bold">Your CS2 inventory value</h2>
      {inventory?.ok ? (
        <div className="mt-3 space-y-1">
          {inventory.refreshFailed && <p className="text-sm text-amber-200">Last known items from {date.format(new Date(inventory.fetchedAt))} UTC. Steam could not refresh this list.</p>}
          <p className="display text-3xl font-bold text-silver">{inventory.pricedCount ? fmtUsd(inventory.totalUsdCents) : "No priced items"}</p>
          <p className="text-sm text-mute">{inventory.pricedCount} of {inventory.itemCount} items priced using Skinport estimates in USD.{inventory.truncated && " Steam returned a partial inventory."}</p>
          <p className="text-xs text-dim">Inventory checked {date.format(new Date(inventory.fetchedAt))} UTC · Prices from {date.format(new Date(inventory.priceAsOf))} UTC</p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-mute">{inventory?.message ?? "The estimate is temporarily unavailable."} {inventory?.state === "private" && "To see an estimate, open your Steam privacy settings and set Inventory to Public."}</p>
      )}
      <Link href={href} prefetch={false} className="btn btn-ghost btn-sm mt-4">Open inventory checker</Link>
    </section>
  );
}
