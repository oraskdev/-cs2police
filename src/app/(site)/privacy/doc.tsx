import Link from "next/link";
import type { ReactNode } from "react";
import { breadcrumbLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";

/** Shared shell for the static company and legal documents. */
export const UPDATED_ISO = "2026-12-06";
const modifiedDate = (path: string) => path === "/privacy" ? "2026-12-27" : ["/terms","/refund-policy"].includes(path) ? "2026-12-17" : path === "/about" ? "2026-12-11" : UPDATED_ISO;

export function docMeta(p: { title: string; description: string; path: string }) {
  return pageMeta({ ...p, type: "article", publishedTime: UPDATED_ISO, modifiedTime: modifiedDate(p.path) });
}

const LEGAL: [string, string][] = [["/privacy", "Privacy notice"], ["/terms", "Terms of use"], ["/acceptable-use", "Acceptable use"], ["/disclaimer", "Disclaimer"], ["/refund-policy", "Payments & refunds"]];
const COMPANY: [string, string][] = [["/about", "About & methodology"], ["/contact", "Contact & support"], ["/report-abuse", "Report abuse"], ["/security", "Security"], ["/media-kit", "Media kit"], ["/embed", "Embed our tools"]];

export function LegalReviewNote() {
  return <Notice tone="warn" title="Legal review pending">This document has not yet been reviewed by a lawyer; a legal review is required before paid features launch.</Notice>;
}

export function DocPage({ path, crumb, eyebrow, h1, lead, legal = false, wide = false, aside, children }: { path: string; crumb: string; eyebrow: string; h1: string; lead: ReactNode; legal?: boolean; wide?: boolean; aside?: ReactNode; children: ReactNode }) {
  const updated = modifiedDate(path);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: crumb }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{h1}</h1>
        <div className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{lead}</div>
        <p className="mt-2 text-sm text-dim">Last updated <time dateTime={updated}>{new Date(updated).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })}</time></p>
      </header>
      {legal && <div className="mt-6 max-w-3xl"><LegalReviewNote /></div>}

      <div className={`mt-10 grid gap-12 ${wide ? "" : "lg:grid-cols-[minmax(0,1fr)_300px]"}`}>
        <div className="min-w-0">{children}</div>
        {!wide && (
          <aside className="min-w-0 space-y-4">
            {aside}
            <nav aria-label="Legal documents" className="panel p-5">
              <h2 className="display text-base font-semibold">Legal</h2>
              <ul className="mt-2 space-y-1 text-sm">{LEGAL.map(([h, l]) => <li key={h}>{h === path ? <span aria-current="page" className="inline-flex min-h-9 items-center text-silver">{l}</span> : <Link className="inline-flex min-h-9 items-center text-blue-2 hover:underline" href={h}>{l}</Link>}</li>)}</ul>
            </nav>
            <nav aria-label="Company pages" className="panel p-5">
              <h2 className="display text-base font-semibold">Company</h2>
              <ul className="mt-2 space-y-1 text-sm">{COMPANY.map(([h, l]) => <li key={h}>{h === path ? <span aria-current="page" className="inline-flex min-h-9 items-center text-silver">{l}</span> : <Link className="inline-flex min-h-9 items-center text-blue-2 hover:underline" href={h}>{l}</Link>}</li>)}</ul>
            </nav>
            <Notice title="Independent service">CS2Police is not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency.</Notice>
          </aside>
        )}
      </div>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: crumb, path }])} />
    </div>
  );
}
