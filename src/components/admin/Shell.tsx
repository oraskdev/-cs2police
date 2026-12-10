"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function AdminNav({ nav }: { nav: { href: string; label: string; group: string }[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const groups = [...new Set(nav.map((n) => n.group))];
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || (path.startsWith(href + "/") && !nav.some((n) => n.href !== href && n.href.startsWith(href + "/") && path.startsWith(n.href))));
  return (
    <div className="px-3 pb-3">
      <button type="button" className="btn btn-ghost btn-sm mb-2 w-full lg:hidden" aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen((v) => !v)}>{open ? "Hide menu" : "Admin menu"}</button>
      <nav id="admin-nav" aria-label="Admin" className={`${open ? "block" : "hidden"} lg:block`}>
        {groups.map((g) => (
          <div key={g} className="mb-3">
            <p className="px-2 pb-1 text-[.65rem] font-bold uppercase tracking-widest text-dim">{g}</p>
            <ul>
              {nav.filter((n) => n.group === g).map((n) => (
                <li key={n.href}><Link prefetch={false} href={n.href} aria-current={active(n.href) ? "page" : undefined} className={`flex min-h-10 items-center rounded-lg px-2.5 text-sm ${active(n.href) ? "bg-[rgba(66,141,255,.16)] font-semibold text-silver" : "text-mute hover:bg-[rgba(66,141,255,.08)] hover:text-silver"}`}>{n.label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

/** Global search: SteamID, username, internal ID, case ID, order ID. */
export function AdminSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form className="min-w-0 basis-full sm:basis-auto sm:flex-1" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/admin/search?q=${encodeURIComponent(q.trim())}`); }}>
      <label htmlFor="admin-q" className="sr-only">Search users, cases and orders</label>
      <input id="admin-q" type="search" className="input !min-h-10 max-w-md" placeholder="Search SteamID, name, case or order ID…" value={q} onChange={(e) => setQ(e.target.value)} />
    </form>
  );
}

export function AdminSignOut() {
  return <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/"; }}>Sign out</button>;
}
