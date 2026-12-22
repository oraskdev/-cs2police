"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fetchMe, type Me } from "./me";
import { useT } from "@/i18n/client";

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let on = true;
    fetchMe().then((j) => on && setMe(j));
    return () => { on = false; };
  }, []);
  return me;
}

export function SteamSignIn({ className = "btn btn-ghost btn-sm", label }: { className?: string; label?: string }) {
  const path = usePathname();
  const t = useT();
  return (
    <a className={className} href={`/api/auth/steam/login?next=${encodeURIComponent(path || "/")}`} rel="nofollow">
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="12" cy="12" r="10" opacity=".25" /><circle cx="15.500" cy="9" r="3" /><circle cx="8.500" cy="15" r="2.200" /><path d="m10.300 14 3.200-3.400 1.400 1.300-3.300 3.500z" /></svg>
      {label ?? t("auth.signIn", "Sign in with Steam")}
    </a>
  );
}

/** Auth state is fetched client-side so public pages stay statically cacheable. */
export function HeaderAuth() {
  const me = useMe();
  if (!me) return <span className="hidden h-9 w-[168px] lg:block" aria-hidden="true" />;
  if (!me.user) return <span className="hidden lg:block"><SteamSignIn /></span>;
  return (
    <Link href="/dashboard" className="btn btn-ghost btn-sm hidden lg:inline-flex" rel="nofollow">
      {me.user.avatar ? <img src={me.user.avatar} alt="" width={22} height={22} className="rounded" /> : null}
      <span className="max-w-[120px] truncate">{me.user.name}</span>
    </Link>
  );
}

export function MobileMenu({ nav }: { nav: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const me = useMe();
  const btn = useRef<HTMLButtonElement>(null);
  // Keep every primary link in server HTML. On wide screens with longer translations,
  // move trailing links into the existing menu when the actual font no longer fits.
  useEffect(() => {
    const menu = btn.current?.parentElement;
    const primary = menu?.closest("header")?.querySelector<HTMLElement>("[data-header-nav]");
    const list = primary?.querySelector("ul");
    if (!menu || !primary || !list) return;
    const links = Array.from(list.children) as HTMLElement[];
    const fit = () => {
      menu.style.display = "";
      for (const link of links) link.hidden = false;
      if (!primary.clientWidth || list.offsetWidth <= primary.clientWidth) return;
      menu.style.display = "block";
      for (const link of [...links].reverse()) {
        if (list.offsetWidth <= primary.clientWidth) break;
        link.hidden = true;
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(primary);
    observer.observe(list);
    fit();
    return () => observer.disconnect();
  }, [nav]);
  const t = useT();
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="min-[72rem]:hidden">
      <button ref={btn} type="button" className="btn btn-ghost btn-sm !min-h-11 !px-3" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((v) => !v)}>
        <span className="sr-only">{open ? t("menu.close", "Close menu") : t("menu.open", "Open menu")}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <div id="mobile-nav" className="max-h-[75dvh] overflow-y-auto absolute inset-x-0 top-16 border-b border-line bg-ink-2 shadow-2xl">
          <nav aria-label={t("menu.mobile", "Mobile")} className="container-x py-3">
            <ul className="grid gap-1">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} prefetch={n.href.endsWith("/cs2-predictions") ? false : null} className={`flex min-h-12 items-center rounded-lg px-3 text-base font-medium hover:bg-[rgba(66,141,255,.1)] ${n.href.endsWith("/cs2-predictions") ? "bg-cyan-400/10 text-cyan-200" : "text-silver"}`}>{n.label}</Link>
                </li>
              ))}
              <li>
                <Link href="/favorites" rel="nofollow" className="flex min-h-12 items-center rounded-lg px-3 text-base font-medium text-silver hover:bg-[rgba(66,141,255,.1)]">{t("menu.favorites", "Favorites")}</Link>
              </li>
              <li className="mt-2 border-t border-line pt-3">
                {me?.user ? <Link href="/dashboard" rel="nofollow" className="btn btn-ghost w-full">{t("menu.dashboard", "Dashboard")} — {me.user.name}</Link> : <SteamSignIn className="btn btn-primary w-full" />}
              </li>
            </ul>
          </nav>
        </div>
      )}
    </div>
  );
}
