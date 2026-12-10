import Link from "next/link";
import type { ReactNode } from "react";

export function PageHead({ title, lead, actions }: { title: string; lead?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h1 className="text-2xl font-bold md:text-3xl">{title}</h1>{lead && <p className="mt-1 max-w-3xl text-sm text-mute">{lead}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** KPI card that always links to the underlying filtered records. `value === null` renders "Unavailable", never 0. */
export function Kpi({ label, value, href, sub, approx }: { label: string; value: number | string | null; href: string; sub?: string; approx?: boolean }) {
  return (
    <Link prefetch={false} href={href} className="panel panel-hover block p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
      <p className="mono mt-1 text-2xl font-bold text-silver">{value === null ? <span className="text-base font-semibold text-mute">Unavailable</span> : <>{approx ? "≈ " : ""}{typeof value === "number" ? value.toLocaleString("en-US") : value}</>}</p>
      {sub && <p className="mt-1 text-xs text-dim">{sub}</p>}
      <p className="mt-2 text-xs font-semibold text-blue-2">View records →</p>
    </Link>
  );
}

export function Pager({ page, size, total, base, params }: { page: number; size: number; total: number; base: string; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const href = (p: number) => { const q = new URLSearchParams(); for (const [k, v] of Object.entries(params)) if (v) q.set(k, v); q.set("page", String(p)); return `${base}?${q}`; };
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-mute">
      <span>{total.toLocaleString("en-US")} record{total === 1 ? "" : "s"} · page {page} of {pages}</span>
      <span className="flex gap-2">
        {page > 1 ? <Link className="btn btn-ghost btn-sm" href={href(page - 1)}>Previous</Link> : <span className="btn btn-ghost btn-sm" aria-disabled="true">Previous</span>}
        {page < pages ? <Link className="btn btn-ghost btn-sm" href={href(page + 1)}>Next</Link> : <span className="btn btn-ghost btn-sm" aria-disabled="true">Next</span>}
      </span>
    </nav>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line-2 p-6 text-center text-sm text-mute">{children}</p>;
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="panel p-4 md:p-5">
      {(title || actions) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h2 className="display text-lg font-semibold">{title}</h2>}{actions}</div>}
      {children}
    </section>
  );
}

/** GET filter form: all filters live in the URL so every view is linkable from KPI cards. */
export function FilterBar({ children, action }: { children: ReactNode; action: string }) {
  return (
    <form method="get" action={action} className="panel mb-4 grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      {children}
      <div className="col-span-full flex flex-wrap gap-2">
        <button className="btn btn-primary btn-sm">Apply</button>
        <Link prefetch={false} href={action} className="btn btn-ghost btn-sm">Reset</Link>
      </div>
    </form>
  );
}

export function F({ label, name, children }: { label: string; name: string; children: ReactNode }) {
  return <div className="min-w-0"><label className="label !text-xs" htmlFor={`f-${name}`}>{label}</label>{children}</div>;
}

export const fmtDT = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—");
export const fmtD = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "—");
export const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function JsonDiff({ before, after }: { before: unknown; after: unknown }) {
  return (
    <div className="grid gap-2 md:grid-cols-2">
      <div><p className="text-xs font-semibold uppercase text-dim">Before</p><pre className="mono mt-1 max-h-48 overflow-auto rounded-lg border border-line bg-ink p-2 text-xs text-mute">{before === null || before === undefined ? "—" : JSON.stringify(before, null, 2)}</pre></div>
      <div><p className="text-xs font-semibold uppercase text-dim">After</p><pre className="mono mt-1 max-h-48 overflow-auto rounded-lg border border-line bg-ink p-2 text-xs text-silver">{after === null || after === undefined ? "—" : JSON.stringify(after, null, 2)}</pre></div>
    </div>
  );
}
