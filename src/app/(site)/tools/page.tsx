import { PredictionLink } from "@/components/predictions/PredictionLink";
import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolDirectory } from "@/components/ToolDirectory";
import { IconTile, deptStyle } from "@/components/icons/ToolIcon";
import { DEPARTMENTS, departmentPath, toolsInDepartment } from "@/tools/departments";
import { visibleTools } from "@/lib/visible-tools";
import { withAlternates } from "@/lib/i18n-seo";

export const revalidate = 300;

// Reviewed translations join the hreflang cluster (spec section 30); unchanged while none are reviewed.
export async function generateMetadata() {
  const count = (await visibleTools()).length;
  return withAlternates(pageMeta({
    title: `${count} Free CS2 Tools, Checkers & Calculators`,
    description: `Browse ${count} free CS2 tools. Check Steam profiles, VAC bans and inventory value, convert sensitivity, design a crosshair or build a config without signing in.`,
    path: "/tools",
  }), "/tools");
}

export default async function ToolsPage() {
  const all = await visibleTools();
  const tools = all.map((t) => ({ slug: t.slug, name: t.name, blurb: t.blurb, department: t.department, keywords: t.keywords }));
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Tools" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Tool directory</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">Free CS2 tools</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">{tools.length} working tools for Counter-Strike 2 players, organised into eight departments. No account needed, no ads pretending to be buttons. Every tool lists its formula or data source and the date it was last reviewed.</p>
      </header>
      <p className="mt-4">Also available with free sign-in · <Link href="/cs2-cheat-checker" className="text-blue-2 underline">CS2 demo cheat checker</Link> · <Link href="/chrome-extension" className="text-blue-2 underline">Chrome report helper</Link></p>
      <PredictionLink />

      <section className="mt-8" aria-labelledby="depts-h">
        <h2 id="depts-h" className="sr-only">Tool departments</h2>
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {DEPARTMENTS.map((d) => {
            const n = toolsInDepartment(all, d.slug).length;
            return (
              <li key={d.slug}>
                <Link href={departmentPath(d.slug)} prefetch={false} className="panel panel-hover group flex h-full min-w-0 flex-col gap-3 p-3 sm:p-4" style={deptStyle(d.slug)} data-dept-card={d.slug}>
                  <span className="flex flex-col gap-2 xs:flex-row xs:items-center xs:gap-3">
                    <IconTile department={d.slug} />
                    <span className="min-w-0">
                      <span className="display block font-semibold leading-tight text-silver group-hover:text-blue-2">{d.name}</span>
                      <span className="mono dept-label block text-xs">{n} {n === 1 ? "tool" : "tools"}</span>
                    </span>
                  </span>
                  <span className="hidden text-sm leading-snug text-mute sm:block">{d.tagline}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <ToolDirectory tools={tools} departments={DEPARTMENTS.map((d) => ({ id: d.slug, label: d.name, tagline: d.tagline }))} />
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Tools", path: "/tools" }])} />
    </div>
  );
}
