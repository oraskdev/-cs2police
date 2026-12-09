import Link from "next/link";
import { Mark, Wordmark } from "./Logo";
import { isFestive } from "@/lib/season";
import { HeaderAuth, MobileMenu } from "./HeaderClient";
import { SiteSearch } from "./search/SiteSearch";

export const NAV = [
  { href: "/report-now", label: "Report" },
  { href: "/steam-profile-checker", label: "Player Check" },
  { href: "/vac-ban-checker", label: "VAC Checker" },
  { href: "/tools", label: "Tools" },
  { href: "/esports", label: "Esports" },
  { href: "/news", label: "News" },
  { href: "/guides", label: "Guides" },
];

export function Header() {
  const festive = isFestive();
  return (
    <header className={`sticky top-0 z-40 border-b border-line bg-[rgba(11,17,27,.86)] backdrop-blur-md${festive ? " festive-header" : ""}`}>
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="CS2Police home">
          <Mark size={34} hat={festive} />
          <Wordmark className="text-xl" />
        </Link>
        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="flex min-h-11 items-center rounded-lg px-3 text-[.93rem] font-medium text-mute transition-colors hover:bg-[rgba(66,141,255,.1)] hover:text-silver">{n.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <SiteSearch />
          <HeaderAuth />
          <MobileMenu nav={NAV} />
        </div>
      </div>
    </header>
  );
}
