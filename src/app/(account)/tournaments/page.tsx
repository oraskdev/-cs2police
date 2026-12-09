import type { Metadata } from "next";
import Link from "next/link";
import { getAuth } from "@/lib/session";
import { listTournaments, FORMAT_LABEL } from "@/lib/tournaments/service";
import { CreateTournament } from "./CreateTournament";

export const metadata: Metadata = { title: "Tournament organizer", description: "Run private or public CS2 community tournaments: brackets, round robins, score confirmation.", robots: { index: false, follow: true, nocache: true } };

type Card = Awaited<ReturnType<typeof listTournaments>>["public"][number];

function List({ items, empty }: { items: Card[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-mute">{empty}</p>;
  return (
    <ul className="grid gap-2">
      {items.map((t) => (
        <li key={t.id}><Link href={`/tournaments/${t.id}`} className="panel-hover flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
          <span className="min-w-0 break-words font-semibold">{t.name}</span>
          <span className="flex flex-wrap gap-1 text-sm text-mute"><span className="badge">{FORMAT_LABEL[t.format]}</span><span className="badge">{t.status.replace("_", " ").toLowerCase()}</span>{t.visibility === "PUBLIC" && <span className="badge badge-blue">public</span>}<span>{t.entries}/{t.maxEntries}</span></span>
        </Link></li>
      ))}
    </ul>
  );
}

export default async function Page() {
  const a = await getAuth();
  const d = await listTournaments(a?.user ?? null);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Community · tournaments</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Tournament organizer</h1>
      <p className="mt-2 max-w-3xl text-mute">Run a community cup for your friends, league or server: single or double elimination with seeding and byes, or a round robin. Teams report their own scores and the other side confirms. Tournaments are private unless you make them public. No wagering, entry fees or prizes are handled here.</p>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-5">
          {a && <section className="panel p-4" aria-labelledby="mine-h"><h2 id="mine-h" className="mb-2 text-lg font-bold">You organize</h2><List items={d.mine} empty="You have not created a tournament yet." /></section>}
          {a && d.invited.length > 0 && <section className="panel p-4" aria-labelledby="inv-h"><h2 id="inv-h" className="mb-2 text-lg font-bold">Invitations</h2><List items={d.invited} empty="" /></section>}
          {a && <section className="panel p-4" aria-labelledby="play-h"><h2 id="play-h" className="mb-2 text-lg font-bold">You play in</h2><List items={d.participating} empty="You are not entered in any tournament." /></section>}
          <section className="panel p-4" aria-labelledby="pub-h"><h2 id="pub-h" className="mb-2 text-lg font-bold">Public tournaments</h2><List items={d.public} empty="No public tournaments right now." /></section>
        </div>
        <section className="panel content-start p-4" aria-labelledby="new-h">
          <h2 id="new-h" className="text-lg font-bold">New tournament</h2>
          {a ? <CreateTournament /> : <p className="mt-2 text-sm text-mute"><a className="text-blue-2 underline" href="/signin?next=/tournaments">Sign in with Steam</a> to organize a tournament.</p>}
          <p className="mt-4 text-sm text-mute">Need a team first? Create one on the <Link className="text-blue-2 underline" href="/teams?tab=teams">Teams page</Link>. <Link className="text-blue-2 underline" href="/teams/rules">Community rules</Link> apply.</p>
        </section>
      </div>
    </div>
  );
}
