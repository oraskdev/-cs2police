import Link from "next/link";
import type { ReactNode } from "react";

export function Crumbs({ items }: { items: { name: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-dim">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className="text-line-2">/</span>}
            {it.href ? <Link href={it.href} className="hover:text-blue-2 underline-offset-4 hover:underline py-1">{it.name}</Link> : <span aria-current="page" className="text-mute">{it.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "danger" | "ok"; title?: string; children: ReactNode }) {
  const tones = {
    info: "border-line-2 bg-[rgba(66,141,255,.08)]",
    warn: "border-[#7a5b10] bg-[rgba(251,191,36,.07)]",
    danger: "border-[#7a2d3a] bg-[rgba(255,107,107,.08)]",
    ok: "border-[#1f6b3d] bg-[rgba(74,222,128,.07)]",
  } as const;
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed text-[#cdd8ea] ${tones[tone]}`}>
      {title && <p className="mb-1 font-semibold text-silver">{title}</p>}
      {children}
    </div>
  );
}

export function SectionHead({ eyebrow, title, lead, action }: { eyebrow?: string; title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="text-2xl font-bold md:text-3xl">{title}</h2>
        {lead && <p className="mt-2 text-mute">{lead}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="panel p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-dim">{label}</p>
      <p className="mono mt-1 text-2xl font-bold text-silver">{value}</p>
      {sub && <p className="mt-1 text-xs text-dim">{sub}</p>}
    </div>
  );
}

/** Honest "unavailable" state. Unavailable is never rendered as zero or as a clean result. */
export function Unavailable({ title = "Unavailable right now", children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="panel border-dashed p-6 text-center">
      <p className="display text-lg font-semibold">{title}</p>
      <div className="mx-auto mt-2 max-w-xl text-sm text-mute">{children}</div>
    </div>
  );
}
