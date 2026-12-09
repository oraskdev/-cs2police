import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAuth, HttpError } from "@/lib/session";
import { db } from "@/lib/db";
import { getTournament, indexable, previewTournamentInvite } from "@/lib/tournaments/service";
import { TournamentView } from "./TournamentView";

type P = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load(id: string) {
  const a = await getAuth();
  try { return { a, data: await getTournament(a?.user ?? null, id) }; } catch (e) {
    if (e instanceof HttpError && e.status === 404) return { a, data: null };
    throw e;
  }
}

/** Private and unfinished tournaments are never indexed; a public, completed one may be. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params;
  const { data } = await load(id);
  if (!data) return { title: "Tournament", robots: { index: false, follow: false, nocache: true } };
  const ok = indexable(data.tournament);
  return {
    title: `${data.tournament.name}: ${data.tournament.formatLabel} results`,
    description: `${data.tournament.formatLabel} CS2 community tournament with ${data.entries.length} entries${data.tournament.status === "COMPLETED" ? ", final results and bracket" : ""}.`,
    robots: ok ? { index: true, follow: true } : { index: false, follow: false, nocache: true },
    ...(ok ? { alternates: { canonical: `/tournaments/${id}` } } : {}),
  };
}

export default async function Page({ params, searchParams }: P) {
  const { id } = await params;
  const sp = await searchParams;
  const invite = typeof sp.invite === "string" ? sp.invite.slice(0, 100) : "";
  const { a, data } = await load(id);
  const preview = invite ? await previewTournamentInvite(id, invite) : null;
  if (!data && preview?.status !== "ok") {
    if (preview) {
      return (
        <div className="container-x max-w-xl pb-10 pt-6 md:pt-10"><div className="panel p-5">
          <h1 className="text-2xl font-bold">{preview.status === "expired" ? "This invite link has expired" : preview.status === "used" ? "This invite link has been used up" : "This invite link is not valid"}</h1>
          <p className="mt-2 text-sm text-mute">Ask the organizer for a new link.</p><Link className="btn btn-ghost mt-4" href="/tournaments">Tournaments</Link>
        </div></div>
      );
    }
    notFound();
  }
  const myTeams = a ? await db.teamMember.findMany({ where: { userId: a.user.id, role: { in: ["OWNER", "CAPTAIN"] } }, include: { team: { select: { id: true, name: true, tag: true } } } }) : [];
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow"><Link href="/tournaments" className="hover:underline">Tournaments</Link>{data?.tournament.visibility === "PUBLIC" ? " · public" : " · private"}</p>
      <TournamentView
        id={id}
        initial={data}
        invite={preview?.status === "ok" ? { token: invite, name: preview.name } : null}
        signedIn={!!a}
        myTeams={myTeams.map((m) => ({ id: m.team.id, name: m.team.tag ? `${m.team.name} [${m.team.tag}]` : m.team.name }))}
      />
    </div>
  );
}
