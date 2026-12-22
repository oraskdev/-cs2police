import Link from "next/link";
import { Mark, Wordmark } from "./Logo";
import { isFestive } from "@/lib/season";
import { HeaderAuth, MobileMenu } from "./HeaderClient";
import { SiteSearch } from "./search/SiteSearch";
import type { Locale } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { linker } from "@/i18n/content";

export const NAV = [
  { href: "/report-now", label: "Report" },
  { href: "/steam-profile-checker", label: "Player Check" },
  { href: "/vac-ban-checker", label: "VAC Checker" },
  { href: "/cs2-map-rank-checker", label: "Rank Check" },
  { href: "/tools", label: "Tools" },
  { href: "/esports", label: "Esports" },
  { href: "/cs2-predictions", label: "Predictions" },
  { href: "/news", label: "News" },
  { href: "/guides", label: "Guides" },
];

export function Header({ locale = "en" }: { locale?: Locale }) {
  const festive = isFestive();
  // Localized pages translate labels and keep links in the locale where a translation exists; English is unchanged.
  const t = getT(locale);
  const L = linker(locale);
  const nav = NAV.map((n) => ({ href: L(n.href), label: t(`nav:${n.href}`, n.label) }));
  return (
    <header className={`sticky top-0 z-40 border-b border-line bg-ink${festive ? " festive-header" : ""}`}>
      <div className="mx-auto flex h-16 w-full max-w-[90rem] items-center justify-between gap-2 px-4 md:px-6">
        <Link href={L("/")} className="flex min-h-11 shrink-0 items-center gap-2.5" aria-label={t("header.home", "CS2Police home")}>
          <Mark size={34} hat={festive} />
          <Wordmark className="text-xl" />
        </Link>
        <nav aria-label={t("header.primary", "Primary")} data-header-nav className="hidden min-w-0 flex-1 overflow-x-auto min-[72rem]:block">
          <ul className="mx-auto flex w-max items-center gap-0.5">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} prefetch={n.href.endsWith("/cs2-predictions") ? false : null} className={`flex min-h-11 items-center whitespace-nowrap rounded-lg px-1.5 text-sm font-medium leading-tight transition-colors hover:bg-[rgba(66,141,255,.1)] hover:text-silver 2xl:px-2 ${n.href.endsWith("/cs2-predictions") ? "bg-cyan-400/10 text-cyan-200" : "text-mute"}`}>{n.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <SiteSearch />
          <div className="hidden min-h-9 items-center justify-end min-[72rem]:flex"><HeaderAuth /></div>
          <MobileMenu nav={nav} />
        </div>
      </div>
    </header>
  );
}
