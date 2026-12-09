import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/guard";
import { HttpError } from "@/lib/session";
import { db } from "@/lib/db";
import { getTeam } from "@/lib/community/teams";
import { MAPS } from "@/content/maps";
import { TeamWorkspace } from "./TeamWorkspace";

export const metadata: Metadata = { title: "Team workspace", robots: { index: false, follow: false, nocache: true } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await pageUser(`/teams/${id}`);
  let data: Awaited<ReturnType<typeof getTeam>>;
  try { data = await getTeam(user.id, id); } catch (e) {
    // Non-members get the same 404 as a team that does not exist.
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
  const [configs, matches] = await Promise.all([
    db.savedConfig.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, name: true, tool: true } }),
    db.matchRecord.findMany({ where: { userId: user.id }, orderBy: { playedAt: "desc" }, take: 30, select: { id: true, playedAt: true, map: true, roundsWon: true, roundsLost: true } }),
  ]);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow"><Link href="/teams?tab=teams" className="hover:underline">Teams</Link> · private workspace</p>
      <TeamWorkspace
        initial={data}
        maps={MAPS.map((m) => ({ slug: m.slug, name: m.name }))}
        myConfigs={configs}
        myMatches={matches.map((m) => ({ id: m.id, playedAt: m.playedAt.toISOString(), map: m.map, roundsWon: m.roundsWon, roundsLost: m.roundsLost }))}
      />
    </div>
  );
}
