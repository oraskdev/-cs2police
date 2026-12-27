import type { Metadata } from "next";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { DemoUploads } from "./DemoUploads";

export const metadata: Metadata = { title: "Demo analysis", robots: { index: false, follow: false } };

export default async function Page() {
  await pageUser("/match-review/demos");
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Free CS2 demo analysis and AI cheat review</h1>
      <p className="mt-2 max-w-3xl text-mute">
        Upload one of your own CS2 demos and get a round timeline, kills, damage, utility, opening duels, trades and K/D, ADR and KAST for every player.
        See the whole roster, then expand each player to review unusual kills by round and tick. Only you can see the results. <Link href="/match-review" className="text-blue-2 underline">Back to Match Review</Link>
      </p>
      <DemoUploads />
    </div>
  );
}
