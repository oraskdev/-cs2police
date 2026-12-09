"use client";
import Link from "next/link";
import { useRecentTools } from "@/components/favorites/store";

export function RecentToolsWidget({ names }: { names: Record<string, string> }) {
  const recent = useRecentTools().filter((r) => names[r.slug]).slice(0, 8);
  if (!recent.length) return <p className="text-mute">Tools you open in this browser appear here.</p>;
  return <div className="flex flex-wrap gap-2">{recent.map((r) => <Link key={r.slug} className="btn btn-ghost btn-sm" href={`/${r.slug}`}>{names[r.slug]}</Link>)}</div>;
}
