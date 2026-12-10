import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { RewardAction } from "@/components/name-rewards/Actions";

export default async function RewardAdmin({ searchParams }: { searchParams: Promise<{ before?: string; view?: string }> }) {
  const auth = await adminPage("finance.manage");
  const { before, view } = await searchParams;
  const pending = view !== "all";
  const cursor = Number(before);
  const [program, total, vested, requested, delivered, rows] = await Promise.all([
    db.nameRewardProgram.findUniqueOrThrow({ where: { id: 1 } }),
    db.nameRewardMember.count({ where: { userId: { not: null } } }),
    db.nameRewardMember.count({ where: { userId: { not: null }, earnedAt: { not: null } } }),
    db.nameRewardMember.count({ where: { userId: { not: null }, requestedAt: { not: null } } }),
    db.nameRewardMember.count({ where: { userId: { not: null }, deliveredAt: { not: null } } }),
    db.nameRewardMember.findMany({
      where: { userId: { not: null }, ...(pending && { requestedAt: { not: null }, deliveredAt: null }), ...(Number.isSafeInteger(cursor) && cursor > 0 && cursor <= 2147483647 && { number: { lt: cursor } }) },
      orderBy: { number: "desc" }, take: 51,
      select: { number: true, requestedAt: true, earnedAt: true, deliveredAt: true, offerId: true, skin: true, steamPriceCents: true, priceDate: true },
    }),
  ]);
  return <div className="space-y-6"><h1 className="text-3xl font-bold">Steam name rewards</h1>
    <section className="panel max-w-xl space-y-3 p-4"><h2 className="text-xl font-bold">Enrollment is {program.open ? "open" : "paused"}</h2>
      <p>Pausing closes new signups immediately. Existing members keep their progress and can finish, restart a streak and redeem.</p>
      {auth.user.role === "OWNER" && <RewardAction action="enrollment" open={!program.open} />}
    </section>
    <p>{total} enrolled · {total - vested} earning · {vested} earned · {requested - delivered} awaiting delivery · {delivered} delivered.</p>
    <p>Earned credit outstanding <strong>${((vested - delivered) * 1.68).toFixed(2)}</strong>. If all current members finish, remaining credit totals <strong>${((total - delivered) * 1.68).toFixed(2)}</strong>.</p>
    <section className="space-y-3"><h2 className="text-xl font-bold">{pending ? "Awaiting delivery" : "All enrollments"}</h2>
      <Link className="underline" href={pending ? "?view=all" : "?view=pending"}>{pending ? "Show all enrollments" : "Show pending deliveries"}</Link>
      {!rows.length && <p>{pending ? "No rewards awaiting delivery." : "No enrollments on this page."}</p>}
      {rows.slice(0, 50).map((s) => <div className="panel space-y-2 p-3" key={s.number}>
        <strong>Member #{s.number}</strong><p>{s.deliveredAt ? "Delivered · " + s.skin + " · $" + ((s.steamPriceCents ?? 0) / 100).toFixed(2) + " on " + s.priceDate?.toISOString().slice(0,10) + " · offer " + s.offerId : s.requestedAt ? "Pending delivery" : s.earnedAt ? "Earned" : "Earning"}</p>
        {s.requestedAt && !s.deliveredAt && <><RewardAction action="trade" number={s.number} /><RewardAction action="deliver" number={s.number} /></>}
      </div>)}
      {rows.length > 50 && <Link className="underline" href={`?view=${pending ? "pending" : "all"}&before=${rows[49].number}`}>Older enrollments</Link>}
    </section></div>;
}
