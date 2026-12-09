import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { LIVE_TOOLS } from "@/tools/registry";
import { Crumbs } from "@/components/ui";
import { SuggestionForm } from "@/components/feedback/SuggestionForm";
import { UsefulnessPrompt } from "@/components/feedback/UsefulnessPrompt";

// A form hub with no content of its own: kept out of the index and the sitemap.
export const metadata = pageMeta({
  title: "Send Feedback or Suggest a Feature",
  description: "Suggest a feature for CS2Police, report a bug or send general feedback. Suggestions are reviewed before they appear on the public roadmap.",
  path: "/feedback",
  noindex: true,
});

export default function FeedbackPage() {
  const tools = LIVE_TOOLS.map((t) => ({ slug: t.slug, name: t.name })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Roadmap", href: "/roadmap" }, { name: "Feedback" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Community feedback</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Send feedback or suggest a feature</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">Tell us what would make CS2Police more useful. Feature suggestions are reviewed by our team; approved ones appear on the <Link href="/roadmap" className="text-blue-2 underline underline-offset-2">public roadmap</Link>, where signed-in users can vote on them.</p>
      </header>
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SuggestionForm tools={tools} />
        <aside className="grid content-start gap-4">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Found a bug?</h2>
            <p className="mt-2 text-sm text-mute">Bug reports go to our support inbox, so you get a reference number and can read our reply.</p>
            <Link href="/contact?category=bug" className="btn btn-ghost btn-sm mt-3">Report a bug</Link>
          </div>
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">General feedback</h2>
            <p className="mt-2 text-sm text-mute">Anything else about the site: what works, what does not, what is confusing.</p>
            <Link href="/contact?category=feedback" className="btn btn-ghost btn-sm mt-3">Send feedback</Link>
          </div>
          <div className="panel p-5 text-sm text-mute">
            <h2 className="display text-base font-semibold text-silver">How moderation works</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Suggestions stay private until a moderator approves them.</li>
              <li>Your name is never shown next to a suggestion.</li>
              <li>Spam, abuse and personal data are removed.</li>
              <li>Vote counts and ratings are real; we never add fake votes or reviews.</li>
            </ul>
          </div>
          <UsefulnessPrompt context="feedback" question="How useful is CS2Police for you?" />
        </aside>
      </div>
    </div>
  );
}
