import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { listRoadmap, type RoadmapItem } from "@/lib/feedback";
import { STATUS_LABEL, isVotableStatus, type FeedbackStatus } from "@/lib/feedback-shared";
import { getTool } from "@/tools/registry";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { RoadmapSignInHint, RoadmapVotesProvider, VoteButton } from "@/components/feedback/RoadmapVotes";
import { UsefulnessPrompt } from "@/components/feedback/UsefulnessPrompt";

export const revalidate = 60;
const PATH = "/roadmap";

const load = () => listRoadmap().catch(() => [] as RoadmapItem[]);

/** Indexed only while it lists at least one approved item; an empty roadmap is a thin page. */
export async function generateMetadata(): Promise<Metadata> {
  const items = await load();
  return pageMeta({
    title: "CS2Police Roadmap and Feature Requests",
    description: "Features suggested by CS2Police users and approved by our team, with real vote counts: what is open for votes, planned, in progress and shipped.",
    path: PATH,
    noindex: items.length === 0,
  });
}

const SECTIONS: { status: FeedbackStatus; lead: string }[] = [
  { status: "in_progress", lead: "Being built now." },
  { status: "planned", lead: "Accepted and scheduled. You can still vote to move them up." },
  { status: "approved", lead: "Approved suggestions waiting for prioritisation. Votes help us decide what to build next." },
  { status: "shipped", lead: "Done and live on the site." },
];

export default async function RoadmapPage() {
  const items = await load();
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Roadmap" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Community feedback</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Roadmap and feature requests</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Features suggested by people who use CS2Police. Every suggestion is reviewed by our team before it appears here, and vote counts are the real number of signed-in users who voted. Names of the people who made a suggestion are never shown.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href="/feedback" className="btn btn-primary">Suggest a feature</Link>
          <Link href="/contact?category=bug" className="btn btn-ghost">Report a bug</Link>
        </div>
      </header>

      <RoadmapVotesProvider>
        <div className="mt-6"><RoadmapSignInHint /></div>
        {items.length === 0 ? (
          <div className="panel mt-8 max-w-3xl p-6">
            <h2 className="display text-lg font-semibold">No approved suggestions yet</h2>
            <p className="mt-2 text-sm text-mute">Nothing has been approved for the public roadmap so far. We do not add placeholder items or invented votes. <Link href="/feedback" className="text-blue-2 underline underline-offset-2">Send the first suggestion</Link>.</p>
          </div>
        ) : (
          SECTIONS.map(({ status, lead }) => {
            const list = items.filter((i) => i.status === status);
            if (list.length === 0) return null;
            return (
              <section key={status} className="mt-10 max-w-4xl" aria-labelledby={`rm-${status}`}>
                <h2 id={`rm-${status}`} className="text-2xl font-bold">{STATUS_LABEL[status]} <span className="text-base font-normal text-dim">({list.length})</span></h2>
                <p className="mt-1 text-sm text-mute">{lead}</p>
                <ul className="mt-4 grid gap-3">
                  {list.map((i) => {
                    const tool = i.toolSlug ? getTool(i.toolSlug) : undefined;
                    return (
                      <li key={i.id} id={`s-${i.id}`} className="panel flex gap-4 p-4">
                        <VoteButton id={i.id} title={i.title} initialCount={i.voteCount} votable={isVotableStatus(i.status)} />
                        <div className="min-w-0">
                          <h3 className="break-words font-semibold text-silver">{i.title}</h3>
                          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-mute">{i.body}</p>
                          {tool && <p className="mt-2 text-xs text-dim">Tool: <Link href={`/${tool.slug}`} className="text-blue-2 underline underline-offset-2">{tool.name}</Link></p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
      </RoadmapVotesProvider>

      <div className="mt-12 max-w-xl"><UsefulnessPrompt context="roadmap" question="How useful is this roadmap?" /></div>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Roadmap", path: PATH }])} />
    </div>
  );
}
