import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { RewardAction } from "@/components/name-rewards/Actions";

export default async function RewardAdmin({ searchParams }: { searchParams: Promise<{ before?: string; view?: string }> }) {
  const auth = await adminPage("finance.manage");
  const { before, view = "pending" } = await searchParams;
  const cursor = Number(before);
  const older = Number.isSafeInteger(cursor) && cursor > 0 && cursor <= 2147483647 ? { lt: cursor } : undefined;
  const members = view === "all";
  const active = { member: { userId: { not: null } } };
  const [program, total, outstanding, pending, delivered, claims, enrollments] = await Promise.all([
    db.nameRewardProgram.findUniqueOrThrow({ where: { id: 1 } }),
    db.nameRewardMember.count({ where: { userId: { not: null } } }),
    db.nameRewardClaim.count({ where: { ...active, deliveredAt: null } }),
    db.nameRewardClaim.count({ where: { ...active, requestedAt: { not: null }, deliveredAt: null } }),
    db.nameRewardClaim.count({ where: { deliveredAt: { not: null } } }),
    members ? [] : db.nameRewardClaim.findMany({
      where: { ...active, id: older, ...(view === "history" ? {} : { requestedAt: { not: null }, deliveredAt: null }) },
      orderBy: { id: "desc" }, take: 51, select: { id: true, memberNumber: true, cycle: true, requestedAt: true, deliveredAt: true, skin: true, offerId: true, steamPriceCents: true, priceDate: true },
    }),
    members ? db.nameRewardMember.findMany({ where: { number: older, userId: { not: null } },
      select: { number: true, completedCycles: true, progressMs: true }, orderBy: { number: "desc" }, take: 51 }) : [],
  ]);
  const next = claims.length > 50 ? claims[49].id : enrollments.length > 50 ? enrollments[49].number : null;
  return <div className="space-y-6"><h1 className="text-3xl font-bold">Steam name rewards</h1>
    <section className="panel max-w-xl space-y-3 p-4"><h2 className="text-xl font-bold">Enrollment is {program.open ? "open" : "paused"}</h2>
      <p>Existing members keep earning and redeeming skin rewards when enrollment is paused.</p>
      {auth.user.role === "OWNER" && <RewardAction action="enrollment" open={!program.open} />}
    </section>
    <p>{total} enrolled · {pending} awaiting delivery · {delivered} delivered · ${(outstanding * 1.68).toFixed(2)} earned credit outstanding.</p>
    <nav className="flex flex-wrap gap-4 underline"><Link href="?view=pending">Awaiting delivery</Link><Link href="?view=all">All enrollments</Link><Link href="?view=history">Reward history</Link></nav>
    {!claims.length && !enrollments.length && <p>No matching records.</p>}
    {claims.slice(0,50).map((claim) => <section className="panel space-y-2 p-3" key={claim.id}>
      <strong>Member #{claim.memberNumber} · reward {claim.cycle}</strong>
      <p>{claim.deliveredAt ? "Delivered · " + claim.skin + " · $" + ((claim.steamPriceCents ?? 0) / 100).toFixed(2) + " · " + claim.priceDate?.toISOString().slice(0,10) + " · offer " + claim.offerId : claim.requestedAt ? "Pending delivery" : "Earned"}</p>
      {claim.requestedAt && !claim.deliveredAt && <><RewardAction action="trade" number={claim.memberNumber} cycle={claim.cycle} /><RewardAction action="deliver" number={claim.memberNumber} cycle={claim.cycle} /></>}
    </section>)}
    {enrollments.slice(0,50).map((m) => <p key={m.number}>Member #{m.number} · {m.completedCycles} rewards earned · {Math.floor(m.progressMs / 3600000)} hours this streak.</p>)}
    {next !== null && <Link className="underline" href={{ query: { view, before: next } }}>Older records</Link>}
  </div>;
}
