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
  { href: "/tools", label: "Tools" },
  { href: "/esports", label: "Esports" },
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
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href={L("/")} className="flex min-h-11 min-w-0 shrink items-center gap-2.5" aria-label={t("header.home", "CS2Police home")}>
          <Mark size={34} hat={festive} />
          <Wordmark className="text-xl" />
        </Link>
        <nav aria-label={t("header.primary", "Primary")} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="flex min-h-11 items-center rounded-lg px-3 text-[.93rem] font-medium text-mute transition-colors hover:bg-[rgba(66,141,255,.1)] hover:text-silver">{n.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <SiteSearch />
          <div className="hidden min-h-9 w-[168px] items-center justify-end lg:flex"><HeaderAuth /></div>
          <MobileMenu nav={nav} />
        </div>
      </div>
    </header>
  );
}
