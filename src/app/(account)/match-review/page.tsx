import type { Metadata } from "next";
import { pageUser } from "@/lib/guard";
import { MatchReview } from "./MatchReview";

export const metadata: Metadata = { title: "After Match Review & AI Coach", robots: { index: false, follow: false } };

export default async function Page() {
  await pageUser("/match-review");
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">After Match Review &amp; AI Coach</h1>
      <p className="mt-2 max-w-3xl text-mute">Record your matches, see K/D, ADR, KAST and win rate by map, find recurring issues, and ask the coach for a practice plan built on your own numbers. Only you can see this page.</p>
      <MatchReview />
    </div>
  );
}
