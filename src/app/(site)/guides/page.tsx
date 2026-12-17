import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { GUIDES } from "@/content/guides";
import { GUIDE_CATEGORY_LABEL, type GuideCategory } from "@/content/guides/types";

export const metadata = pageMeta({ title: "CS2 Guides: Fixes, Settings, Reporting & Gameplay", description: "Practical, sourced Counter-Strike 2 guides: fix errors and lag, tune settings and FPS, understand bans and reporting, and improve your game.", path: "/guides" });

export default function GuidesIndex() {
  const cats = (Object.keys(GUIDE_CATEGORY_LABEL) as GuideCategory[]).filter((c) => GUIDES.some((g) => g.category === c));
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Guides" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Guides</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 guides</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">{GUIDES.length} guides written for players, each with its sources listed and the date it was last reviewed. We say so when something is not publicly known.</p>
      </header>
      <PredictionLink />
      <nav aria-label="Guide categories" className="mt-6 flex flex-wrap gap-2">{cats.map((c) => <a key={c} href={`#${c}`} className="btn btn-ghost btn-sm">{GUIDE_CATEGORY_LABEL[c]}</a>)}</nav>
      {cats.map((c) => (
        <section key={c} id={c} className="mt-10 scroll-mt-24" aria-labelledby={`h-${c}`}>
          <h2 id={`h-${c}`} className="text-2xl font-bold">{GUIDE_CATEGORY_LABEL[c]}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {GUIDES.filter((g) => g.category === c).map((g) => (
              <Link key={g.slug} href={`/guides/${g.slug}`} prefetch={false} className="panel panel-hover p-5">
                <span className="display block text-lg font-semibold">{g.title}</span>
                <span className="mt-1 block text-sm text-mute">{g.description}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }])} />
    </div>
  );
}
