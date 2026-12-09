import type { Metadata } from "next";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { cardSources, listShares } from "@/lib/cards/server";
import { CardBuilder } from "./CardBuilder";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Share cards", robots: { index: false, follow: false } };

export default async function Page() {
  const { user } = await pageUser("/dashboard/share-cards");
  const [sources, cards] = await Promise.all([cardSources(user.id), listShares(user.id)]);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Share cards</h1>
      <p className="mt-2 max-w-3xl text-mute">Turn your own training records, achievements, matches, configs and inventory estimate into an image card. Download the PNG, or create a share link: links are unguessable, never indexed, and you can revoke them at any time. Your name is off by default and your SteamID is never shown unless you switch it on for an inventory card. Cards never include other players.</p>
      <CardBuilder sources={sources} initial={cards} />
      <p className="mt-8 text-sm text-mute">Public crosshair and library cards need no link: every <Link className="text-blue-2 underline" href="/configs">community library</Link> config has its own card.</p>
    </div>
  );
}
