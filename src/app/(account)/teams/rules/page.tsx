import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_LIMITS } from "@/lib/community/finder";

export const metadata: Metadata = { title: "Community rules: Team Finder, teams and tournaments", robots: { index: false, follow: true } };

const RULES: [string, string][] = [
  ["Be honest about your skill", "Ranks are typed in by players and shown as self-declared. Do not pretend to be someone else or claim a rank you do not have."],
  ["No cheating, boosting or account trading", "Do not offer or ask for cheats, boosting, account sharing, account sales or rank manipulation. Listings and teams that do are removed."],
  ["No gambling or wagering", "Tournaments here are for fun and practice: no bets, entry fees, money matches or skin wagers. We never handle prizes."],
  ["Respect people", "No harassment, hate speech, threats, sexual content or doxxing. Do not share someone else's contact details or private information."],
  ["No spam or advertising", "Contact requests are for finding teammates. Links are removed automatically and limits apply: " + `${CONTACT_LIMITS.perDay} requests a day, one open request per player, and the same text to at most ${CONTACT_LIMITS.sameMessageRecipients} players a day.`],
  ["Contact details stay private", "Your Discord username and Steam profile link are never shown on your listing. They are shared only with a player whose request you accept, and only what you tick."],
  ["Team spaces are private", "Only members can open a team's notes, schedule, boards and shared configs. Do not post anything there you would not want teammates to read."],
  ["Use block and report", "Block hides you from each other in Team Finder and stops requests. Report sends the listing, message, team or tournament to our moderators, who can hide it."],
];

export default function Page() {
  return (
    <div className="container-x max-w-3xl pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Community</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Community rules</h1>
      <p className="mt-2 text-mute">These rules apply to the Team Finder, team workspaces and the tournament organizer, together with our <Link className="text-blue-2 underline" href="/acceptable-use">acceptable use policy</Link>.</p>
      <ol className="mt-6 grid gap-3">
        {RULES.map(([t, d], i) => <li key={t} className="panel p-4"><h2 className="font-semibold">{i + 1}. {t}</h2><p className="mt-1 text-sm text-mute">{d}</p></li>)}
      </ol>
      <p className="mt-6 text-sm text-mute">Moderators may hide listings, teams or tournaments that break these rules and restrict accounts that keep doing so. Deleting your listing or your account removes your Team Finder data straight away. <Link className="text-blue-2 underline" href="/teams">Back to Team Finder</Link></p>
    </div>
  );
}
