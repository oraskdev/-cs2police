import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { abs, pageMeta, breadcrumbLd, faqLd } from "@/lib/seo";
import { Crumbs } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { IconTile, deptStyle } from "@/components/icons/ToolIcon";
import { DEPARTMENTS, departmentPath, getDepartment, toolsInDepartment } from "@/tools/departments";
import { UNAVAILABLE_TOOLS } from "@/tools/registry";
import { visibleTools } from "@/lib/visible-tools";
import { withAlternates } from "@/lib/i18n-seo";

export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  return DEPARTMENTS.map((d) => ({ department: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ department: string }> }): Promise<Metadata> {
  const d = getDepartment((await params).department);
  if (!d) return {};
  return withAlternates(pageMeta({ title: d.title, description: d.description, path: departmentPath(d.slug), ogTitle: d.name }), departmentPath(d.slug));
}

export default async function DepartmentPage({ params }: { params: Promise<{ department: string }> }) {
  const d = getDepartment((await params).department);
  if (!d) notFound();
  const tools = toolsInDepartment(await visibleTools(), d.slug);
  const comingLater = toolsInDepartment(UNAVAILABLE_TOOLS, d.slug);
  const others = DEPARTMENTS.filter((o) => o.slug !== d.slug);
  const path = departmentPath(d.slug);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10" style={deptStyle(d.slug)}>
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Tools", href: "/tools" }, { name: d.name }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Tool department · {tools.length} free {tools.length === 1 ? "tool" : "tools"}</p>
        <div className="mt-3 flex items-center gap-4" data-h1-row="">
          <IconTile department={d.slug} size="lg" />
          <h1 className="min-w-0 text-3xl font-bold leading-tight md:text-[2.6rem]">{d.h1}</h1>
        </div>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{d.intro}</p>
      </header>

      <section className="mt-10" aria-labelledby="dept-tools-h">
        <h2 id="dept-tools-h" className="text-2xl font-bold">{d.name} tools</h2>
        {tools.length > 0 ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tools.map((t) => <ToolCard key={t.slug} t={t} compact />)}</div>
        ) : (
          <p className="mt-3 text-mute">No tools in this department are switched on right now. The guides and pages below cover the same ground.</p>
        )}
        {comingLater.length > 0 && (
          <div className="mt-5 rounded-xl border border-dashed border-line-2 p-4 text-sm text-mute">
            <p className="font-semibold text-silver">Not available yet</p>
            <ul className="mt-2 space-y-1">
              {comingLater.map((t) => <li key={t.slug}><span className="text-silver">{t.name}</span>: {t.unavailableReason}</li>)}
            </ul>
          </div>
        )}
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          {d.sections.map((s, i) => (
            <section key={s.heading}>
              <h2 className={i === 0 ? "!mt-0" : undefined}>{s.heading}</h2>
              {s.body.map((p, j) => <p key={j}>{p}</p>)}
            </section>
          ))}
          <section>
            <h2>Frequently asked questions</h2>
            <div className="not-prose">
              {d.faq.map((f) => (
                <details key={f.q} className="faq">
                  <summary>{f.q}</summary>
                  <div className="faq-a">{f.a}</div>
                </details>
              ))}
            </div>
          </section>
        </article>

        <aside className="space-y-6">
          <nav className="panel p-5" aria-labelledby="dept-links-h">
            <h2 id="dept-links-h" className="display text-base font-semibold">Related reading</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {d.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} prefetch={false} className="font-semibold text-blue-2 underline-offset-4 hover:underline">{l.label}</Link>
                  <p className="text-mute">{l.note}</p>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>

      <section className="mt-14" aria-labelledby="other-depts-h">
        <h2 id="other-depts-h" className="text-2xl font-bold">More tool departments</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={departmentPath(o.slug)} prefetch={false} className="panel panel-hover group flex h-full min-w-0 items-center gap-3 p-3" style={deptStyle(o.slug)}>
                <IconTile department={o.slug} size="sm" />
                <span className="display min-w-0 font-semibold leading-tight text-silver group-hover:text-blue-2">{o.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-mute">Or browse <Link href="/tools" className="text-blue-2 underline underline-offset-4">every free CS2 tool</Link> on one page.</p>
      </section>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Tools", path: "/tools" }, { name: d.name, path }])} />
      <JsonLd data={faqLd(d.faq)} />
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: d.title,
        description: d.description,
        url: abs(path),
        mainEntity: { "@type": "ItemList", numberOfItems: tools.length, itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: abs(`/${t.slug}`) })) },
      }} />
    </div>
  );
}
