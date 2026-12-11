import { SUPPORTER_TAG } from "@/lib/supporter";
import { chromeStoreUrl } from "@/lib/chrome-store";
import Link from "next/link";
import { HOUR, rewardStatus } from "@/lib/name-rewards";
import { RewardAction } from "./Actions";

export async function Pilot({ userId }: { userId?: string }) {
  const store = chromeStoreUrl();
  const { open, place, nextCycle } = await rewardStatus(userId);
  const hours = place ? Math.floor(place.progressMs / HOUR) : 0;
  return <section id="skin-credit" className="panel skin-reward-panel scroll-mt-24 space-y-4 p-5">
    <h2 className="text-2xl font-bold">Seven-day skin reward</h2>
    <p>Keep <strong>{place?.requiredTag ?? SUPPORTER_TAG}</strong> in your Steam display name to earn one cent in skin credit per verified hour. Every seven-day streak earns another skin. The next streak starts automatically, even while a previous skin is awaiting delivery.</p>
    <p className="text-sm text-mute">You can close the site and the game after enrolling. We check your public Steam name about once an hour, even while you are offline. A confirmed missing tag resets unfinished progress. A missed check pauses the timer until verification resumes. Earned credit stays yours. We send a skin from our inventory with the Steam Community Market price closest to $1.68 USD on the day we send the offer. The exact skin and price can vary. You receive the item through Steam. You never need to send an item or pay a fee.</p>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-amber-200 underline underline-offset-4">
      <Link href="/passive-income-with-cs2police">Estimate your skin credit</Link>
      <Link href="/cs2-reward-streak-planner">Calculate remaining hours</Link>
      <Link href="/cs2-reward-skin-value-matcher">Compare skin prices</Link>
    </div>
    {place ? <>
      {!open && <p role="status">New enrollments are paused. Your membership, progress and redemption stay active.</p>}
      <dl className="flex flex-wrap gap-6"><div><dt>Verified hours</dt><dd>{hours} / 168</dd></div><div><dt>Pending credit</dt><dd>${(hours / 100).toFixed(2)}</dd></div><div><dt>Redeemable credit</dt><dd>${(place._count.claims * 1.68).toFixed(2)}</dd></div></dl>
      <progress className="w-full" aria-label="Verified hours" max={168} value={hours} />
      {place.checkedAt && <p className="text-sm">Last check <time dateTime={place.checkedAt.toISOString()}>{place.checkedAt.toISOString().slice(0,16).replace("T"," ")} UTC</time> · {place.observation === "match" ? "Tag verified" : place.observation === "missing" ? "Tag missing. Restore it to restart your streak." : "Steam verification paused"}</p>}
      <p>Completed seven-day streaks: {place.completedCycles}</p>
      {nextCycle !== null && <RewardAction key={nextCycle} action="redeem" cycle={nextCycle} />}
      {place.claims.length > 0 && <ul className="space-y-2" aria-label="Recent skin rewards">
        {place.claims.map((claim) => <li key={claim.cycle}>Reward {claim.cycle} · {claim.deliveredAt
          ? <><strong>{claim.skin}</strong> · ${((claim.steamPriceCents ?? 0) / 100).toFixed(2)} on Steam · <a className="text-blue-2 underline" href={`https://steamcommunity.com/tradeoffer/${claim.offerId}/`}>View trade</a></>
          : claim.requestedAt ? "Awaiting Steam delivery" : "Ready to redeem"}</li>)}
      </ul>}
    </> : open ? <>
      {userId ? <RewardAction action="enroll" /> : <a className="btn btn-primary" href="/api/auth/steam/login?next=%2Fsupporter%23skin-credit">Sign in with Steam to start earning</a>}
    </> : <p role="status">New enrollments are paused. Existing members can continue earning and redeeming in their dashboard.</p>}
    {userId && <Link className="text-sm text-blue-2 underline" href="/dashboard?tab=rewards">View my rewards dashboard</Link>}
    {userId && store && <a className="btn btn-primary ms-3" href={store}>Add to Chrome</a>}
  </section>;
}
