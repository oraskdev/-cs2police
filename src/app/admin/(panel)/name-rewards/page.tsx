import Link from "next/link";
import type { User } from "@prisma/client";
import { fmtDT } from "@/components/admin/ui";
import { HOUR, TARGET } from "@/lib/name-rewards";
import { isSteamId64 } from "@/lib/steam/ids";
import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { RewardAction } from "@/components/name-rewards/Actions";

const identity = { select: { id: true, personaName: true, steamId: true } } as const;

function MemberIdentity({ user, number }: { user: Pick<User, "id" | "personaName" | "steamId"> | null; number: number }) {
  if (!user) return <strong>Member #{number} · Account unavailable</strong>;
  const valid = isSteamId64(user.steamId);
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="min-w-0">
      <h2 className="text-lg font-bold [overflow-wrap:anywhere]"><bdi>{user.personaName.trim() || "Steam user"}</bdi></h2>
      <p className="text-sm text-mute">Member #{number}{valid && <> · SteamID64 <span className="mono select-all">{user.steamId}</span></>}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Link className="btn btn-ghost btn-sm" prefetch={false} href={"/admin/users/" + user.id}>View user</Link>
      {valid && <a className="btn btn-ghost btn-sm" href={"https://steamcommunity.com/profiles/" + user.steamId} target="_blank" rel="noopener noreferrer">Steam profile</a>}
    </div>
  </div>;
}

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
      orderBy: { id: "desc" }, take: 51, select: { id: true, memberNumber: true, member: { select: { user: identity } }, cycle: true, requestedAt: true, deliveredAt: true, skin: true, offerId: true, steamPriceCents: true, priceDate: true },
    }),
    members ? db.nameRewardMember.findMany({ where: { number: older, userId: { not: null } },
      select: { number: true, user: identity, enrolledAt: true, checkedAt: true, observation: true, completedCycles: true, progressMs: true }, orderBy: { number: "desc" }, take: 51 }) : [],
  ]);
  const next = claims.length > 50 ? claims[49].id : enrollments.length > 50 ? enrollments[49].number : null;
  return <div className="space-y-6"><h1 className="text-3xl font-bold">Steam name rewards</h1>
    <section className="panel max-w-xl space-y-3 p-4"><h2 className="text-xl font-bold">Enrollment is {program.open ? "open" : "paused"}</h2>
      <p>Existing members keep earning and redeeming skin rewards when enrollment is paused.</p>
      {auth.user.role === "OWNER" && <RewardAction action="enrollment" open={!program.open} />}
    </section>
    <p>{total} enrolled · {pending} awaiting delivery · {delivered} delivered · ${(outstanding * 1.68).toFixed(2)} earned credit outstanding.</p>
    <nav aria-label="Name rewards" className="flex flex-wrap gap-4 underline underline-offset-4">
      <Link href="?view=pending" aria-current={!members && view !== "history" ? "page" : undefined}>Awaiting delivery ({pending})</Link>
      <Link href="?view=all" aria-current={members ? "page" : undefined}>All enrollments ({total})</Link>
      <Link href="?view=history" aria-current={view === "history" ? "page" : undefined}>Reward history</Link>
    </nav>
    {!claims.length && !enrollments.length && <p>{!members && view !== "history" && !older
      ? <>No rewards awaiting delivery. {total > 0 && <Link href="?view=all" className="text-blue-2 underline">See enrolled players</Link>}</>
      : "No matching records."}</p>}
    {claims.slice(0,50).map((claim) => <section className="panel space-y-2 p-3" key={claim.id}>
      <MemberIdentity user={claim.member.user} number={claim.memberNumber} />
      <strong>Reward {claim.cycle}</strong>
      <p>{claim.deliveredAt ? "Delivered · " + claim.skin + " · $" + ((claim.steamPriceCents ?? 0) / 100).toFixed(2) + " · " + claim.priceDate?.toISOString().slice(0,10) + " · offer " + claim.offerId : claim.requestedAt ? "Pending delivery" : "Earned"}</p>
      {claim.requestedAt && !claim.deliveredAt && <><RewardAction action="trade" number={claim.memberNumber} cycle={claim.cycle} /><RewardAction action="deliver" number={claim.memberNumber} cycle={claim.cycle} /></>}
    </section>)}
    {enrollments.slice(0,50).map((m) => <section className="panel space-y-3 p-4" key={m.number}>
      <MemberIdentity user={m.user} number={m.number} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3">
        <strong>{Math.floor(m.progressMs / HOUR)} / {TARGET / HOUR} hours this streak</strong>
        <span>{m.completedCycles} {m.completedCycles === 1 ? "reward" : "rewards"} earned</span>
        <span>{m.observation === "match" ? "Tag verified" : m.observation === "missing" ? "Tag missing" : "Check unavailable"}</span>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-mute">
        <span>Enrolled {fmtDT(m.enrolledAt)}</span>
        <span>Last check {fmtDT(m.checkedAt)}</span>
      </div>
    </section>)}
    {next !== null && <Link className="underline" href={{ query: { view, before: next } }}>Older records</Link>}
  </div>;
}
