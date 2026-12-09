import { LIVE_TOOLS } from "@/tools/registry";
import { enabledModuleTools } from "@/lib/faceit";
import { CATEGORY_LABEL, type ToolCategory } from "@/tools/types";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolDirectory } from "@/components/ToolDirectory";
import { getSetting } from "@/lib/settings";

export const revalidate = 300;

export const metadata = pageMeta({
  title: "Free CS2 Tools Online: Calculators, Checkers & Config Builders",
  description: "Browse every free CS2Police tool: Steam and VAC checkers, sensitivity converters, crosshair and config generators, economy calculators and practice tools.",
  path: "/tools",
});

export default async function ToolsPage() {
  // Admin overrides: disabled tools are hidden, featured tools sort first within their category.
  const ov = ((await getSetting("tools.overrides").catch(() => ({}))) ?? {}) as Record<string, { disabled?: boolean; featuredOrder?: number }>;
  const cats = Object.keys(CATEGORY_LABEL) as ToolCategory[];
  const tools = [...LIVE_TOOLS, ...(await enabledModuleTools())].filter((t) => !ov[t.slug]?.disabled).sort((a, b) => (ov[a.slug]?.featuredOrder ?? 1000) - (ov[b.slug]?.featuredOrder ?? 1000)).map((t) => ({ slug: t.slug, name: t.name, blurb: t.blurb, category: t.category, keywords: t.keywords }));
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Tools" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Tool directory</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Free CS2 tools</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">{tools.length} working tools for Counter-Strike 2 players. No account needed, no ads pretending to be buttons. Every tool lists its formula or data source and the date it was last reviewed.</p>
      </header>
      <ToolDirectory tools={tools} categories={cats.map((c) => ({ id: c, label: CATEGORY_LABEL[c] }))} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Tools", path: "/tools" }])} />
    </div>
  );
}
