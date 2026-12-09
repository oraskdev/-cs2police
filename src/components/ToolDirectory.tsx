"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { track } from "./client-ui";
import { ToolCard } from "./ToolCard";
import { IconTile, DepartmentIcon, deptStyle } from "./icons/ToolIcon";
import type { DepartmentSlug } from "@/tools/types";
import { useT } from "@/i18n/client";

/** Localized pages add `href` (localized URL), `lang` (untranslated cards) and `deptLabel`. */
type T = { slug: string; name: string; blurb: string; department: DepartmentSlug; keywords: string[]; href?: string; lang?: string; deptLabel?: string };
type D = { id: DepartmentSlug; label: string; tagline: string; href?: string };

/** Client-side search over the full, server-rendered list (all links exist in the HTML for crawlers). */
export function ToolDirectory({ tools, departments }: { tools: T[]; departments: D[] }) {
  const [q, setQ] = useState("");
  const t = useT();
  const [dept, setDept] = useState<DepartmentSlug | "all">("all");
  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return tools.filter((t) => (dept === "all" || t.department === dept) && words.every((w) => `${t.name} ${t.blurb} ${t.keywords.join(" ")}`.toLowerCase().includes(w)));
  }, [q, dept, tools]);
  // Search analytics (query text + result count only) so no-result searches show up in the admin.
  useEffect(() => {
    const term = q.trim().toLowerCase().slice(0, 60);
    if (term.length < 3) return;
    const id = window.setTimeout(() => track("search", undefined, { q: term, results: filtered.length }), 1500);
    return () => window.clearTimeout(id);
  }, [q, filtered.length]);
  return (
    <div className="mt-8">
      <div className="panel flex flex-col gap-3 p-4">
        <div>
          <label htmlFor="tool-search" className="sr-only">{t("dir.search", "Search tools")}</label>
          <input id="tool-search" type="search" className="input" placeholder={t("dir.placeholder", "Search tools — e.g. sensitivity, crosshair, VAC…")} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </div>
        <div role="group" aria-label={t("dir.filter", "Filter by department")} className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={dept === "all"} onClick={() => setDept("all")} className={`btn btn-sm ${dept === "all" ? "btn-primary" : "btn-ghost"}`}>{t("dir.all", "All")}</button>
          {departments.map((d) => (
            <button key={d.id} type="button" aria-pressed={dept === d.id} onClick={() => setDept(d.id)} className={`btn btn-sm ${dept === d.id ? "btn-primary" : "btn-ghost"}`} style={deptStyle(d.id)}>
              <DepartmentIcon department={d.id} size={16} className={dept === d.id ? "" : "dept-label"} />
              {d.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-4 text-sm text-dim" aria-live="polite">{t("dir.count", "{shown} of {total} tools", { shown: filtered.length, total: tools.length })}</p>
      {departments.filter((d) => dept === "all" || dept === d.id).map((d) => {
        const list = filtered.filter((t) => t.department === d.id);
        if (!list.length) return null;
        return (
          <section key={d.id} className="mt-10 scroll-mt-24" id={`dept-${d.id}`} aria-labelledby={`dept-h-${d.id}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-3">
              <IconTile department={d.id} size="sm" />
              <div className="min-w-0 flex-1">
                <h2 id={`dept-h-${d.id}`} className="text-xl font-bold leading-tight">{d.label}</h2>
                <p className="text-sm text-mute">{d.tagline}</p>
              </div>
              <Link href={d.href ?? `/tools/${d.id}`} prefetch={false} className="text-sm font-semibold text-blue-2 underline-offset-4 hover:underline">{t("dir.explore", "Explore {label}", { label: d.label })} <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></Link>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((x) => <ToolCard key={x.slug} t={x} href={x.href} lang={x.lang} deptLabel={x.deptLabel} compact />)}</div>
          </section>
        );
      })}
      {filtered.length === 0 && <p className="mt-8 text-mute">{t("dir.none", "No tools match that search. Try a broader term such as “sensitivity” or “steam”.")}</p>}
    </div>
  );
}
