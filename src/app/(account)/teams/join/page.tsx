import type { Metadata } from "next";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { previewInvite } from "@/lib/community/teams";
import { JoinButton } from "./JoinButton";

export const metadata: Metadata = { title: "Join a team", robots: { index: false, follow: false, nocache: true } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  await pageUser(`/teams/join?token=${encodeURIComponent(token)}`);
  const p = await previewInvite(token);
  return (
    <div className="container-x max-w-xl pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Teams · invitation</p>
      {p.status === "ok" ? (
        <div className="panel mt-3 p-5">
          <h1 className="text-2xl font-bold">Join {p.team.name}{p.team.tag && <span className="text-mute"> [{p.team.tag}]</span>}</h1>
          <p className="mt-2 text-sm text-mute">You were invited to this team&apos;s private workspace. Members see each other&apos;s Steam names, the team&apos;s notes, schedule, boards and anything shared with the team. You can leave at any time. This link expires {new Date(p.expiresAt).toUTCString()}.</p>
          <JoinButton token={token} />
        </div>
      ) : (
        <div className="panel mt-3 p-5">
          <h1 className="text-2xl font-bold">{p.status === "expired" ? "This invite link has expired" : p.status === "used" ? "This invite link has been used" : "This invite link is not valid"}</h1>
          <p className="mt-2 text-sm text-mute">Ask the team&apos;s owner or a captain for a new link.</p>
          <Link href="/teams?tab=teams" className="btn btn-ghost mt-4">Your teams</Link>
        </div>
      )}
    </div>
  );
}
