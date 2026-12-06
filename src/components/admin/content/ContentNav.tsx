import Link from "next/link";

const TABS = [
  { href: "/admin/content", label: "All content" },
  { href: "/admin/content?view=calendar", label: "Editorial calendar" },
  { href: "/admin/content?view=queue", label: "Quality queue" },
  { href: "/admin/content/feed", label: "News feed" },
  { href: "/admin/content/redirects", label: "Redirects" },
  { href: "/admin/content/media", label: "Media" },
  { href: "/admin/social", label: "Social queue" },
];

export function ContentNav({ current }: { current: string }) {
  return (
    <nav aria-label="Content sections" className="mb-4 flex flex-wrap gap-2">
      {TABS.map((t) => <Link key={t.href} href={t.href} aria-current={t.href === current ? "page" : undefined} className={`btn btn-sm ${t.href === current ? "btn-primary" : "btn-ghost"}`}>{t.label}</Link>)}
    </nav>
  );
}

export const STATUS_BADGE: Record<string, string> = { DRAFT: "", REVIEW: "badge-warn", PUBLISHED: "badge-ok", UNPUBLISHED: "badge-danger" };
