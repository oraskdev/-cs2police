import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { MatchPrep } from "./MatchPrep";

const TITLE = "CS2 Pre-Match Checklist: Warm-Up, Settings & Goals";
const DESC = "Free CS2 pre-match routine: pick your map, run a warm-up, check sensitivity and crosshair, test your connection, tick off audio and hardware, and set goals. Save it to reuse.";

export const metadata: Metadata = pageMeta({ title: TITLE, description: DESC, path: "/match-prep" });

export default function Page() {
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Before Match Assistant", path: "/match-prep" }])} />
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Before Match Assistant" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Match preparation</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">Before Match Assistant</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">A ten-minute routine to start a CS2 match ready: choose the map, warm up with the browser drills, confirm your sensitivity and crosshair, check your connection, tick off audio and hardware, and write down what you want to do better this match. Everything runs in your browser before you launch the game. Nothing here touches the game client.</p>
      </header>
      <MatchPrep />
      <section className="mt-10 max-w-3xl text-[#cdd8ea]">
        <h2 className="text-2xl font-bold text-silver">How to use it</h2>
        <p className="mt-3 leading-relaxed">Build the routine once and save it. Signed-in players keep it in their <Link className="text-blue-2 underline" href="/vault">Config Vault</Link> with version history; without an account it stays in this browser. Before each match, open the page, work down the steps and tick them off. The checklist resets for every new session, but your settings and goals stay.</p>
        <p className="mt-3 leading-relaxed">The connection check measures round trips from your browser to CS2Police, not to Valve&apos;s matchmaking servers, so treat it as a quick test of your own line: high or unstable results usually mean Wi-Fi interference, a busy network or a VPN. Use the in-game net graph for server-side numbers.</p>
        <p className="mt-3 leading-relaxed">This page only prepares you before the match. It gives no live-match help, reads no game memory and sends no input to CS2.</p>
      </section>
    </div>
  );
}
