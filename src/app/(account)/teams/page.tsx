import type { Metadata } from "next";
import Link from "next/link";
import { getAuth } from "@/lib/session";
import { searchListings } from "@/lib/community/finder";
import { DAYS, GOALS, LANGUAGES, REGIONS, ROLES } from "@/lib/community/text";
import { MAPS } from "@/content/maps";
import { TeamsHub } from "./TeamsHub";

// Team Finder listings are never indexed, even public ones (also noindex via the proxy and disallowed in robots.txt).
export const metadata: Metadata = { title: "Team Finder & teams", description: "Find CS2 teammates and run your team's private workspace.", robots: { index: false, follow: false, nocache: true } };

const TABS = ["find", "listing", "requests", "teams"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const a = await getAuth();
  const raw = typeof sp.tab === "string" ? sp.tab : "find";
  const tab = (TABS as readonly string[]).includes(raw) && (a || raw === "find") ? (raw as (typeof TABS)[number]) : "find";
  const listings = await searchListings(a?.user.id ?? null, {});
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Community · opt-in</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Team Finder &amp; teams</h1>
      <p className="mt-2 max-w-3xl text-mute">
        Find players to queue with, then plan together in a private team workspace. Listings are opt-in and hidden until you choose otherwise; contact details are only shared when you accept a request.
        Ranks are typed in by players themselves and are labelled self-declared. Read the <Link className="text-blue-2 underline" href="/teams/rules">community rules</Link> before you post.
      </p>
      <TeamsHub
        signedIn={!!a}
        tab={tab}
        initialListings={listings}
        options={{ regions: [...REGIONS], languages: [...LANGUAGES], roles: [...ROLES], goals: [...GOALS], days: [...DAYS], maps: MAPS.map((m) => ({ slug: m.slug, name: m.name })) }}
      />
    </div>
  );
}
