import { existsSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { db } from "@/lib/db";
import { drawMonth, drawQuery, monthDraws } from "@/lib/giveaway-calendar";
import { isOpen } from "@/lib/giveaway";

export function artFor(slug: string) {
  const month = drawMonth(slug);
  if (!month) return null;
  const draw = monthDraws(month).find(d => d.slug === slug);
  if (!draw) return null;
  const path = "/giveaway/" + draw.id + ".webp";
  if (existsSync(join(process.cwd(), "public", path))) return { path, id: draw.id };
  // Keep a distinct local colourway online even if an upcoming art release is delayed.
  const n = (month.getUTCFullYear() - 2027) * 12 + month.getUTCMonth();
  return {
    path: "/giveaway/2027-01-" + (1 + (n + draw.slot - 1) % 3) + ".webp",
    id: draw.id, filter: `hue-rotate(${(n * 137.508 + draw.slot * 35) % 360}deg)`,
  };
}

export function PrizeArt({ slug }: { slug: string }) {
  const art = artFor(slug);
  if (!art) return null;
  return <figure data-draw-art={art.id} className="overflow-hidden rounded-xl border border-line-2 bg-[#09101d]" lang="en">
    <img src={art.path} width={1024} height={504} style={{ filter: art.filter }} className="block h-auto w-full"
      alt="Illustration of a CS2 knife and a matching pair of gloves" />
    <figcaption className="px-3 py-2 text-xs text-mute">Prize illustration only. Actual items may differ.</figcaption>
  </figure>;
}

export async function DrawCalendar({ slug, path = "/giveaway" }: { slug: string; path?: string }) {
  const month = drawMonth(slug);
  if (!month) return null;
  const dates = monthDraws(month);
  const rows = await db.giveaway.findMany({
    where: { slug: { in: dates.map(d => d.slug) }, status: { not: "DRAFT" } },
    select: { slug: true, startsAt: true, endsAt: true, status: true },
  });
  const now = new Date();
  const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return <section className="mt-5 space-y-3" lang="en" dir="ltr" aria-label="Monthly giveaways">
    <PrizeArt slug={slug} />
    <div>
      <p className="text-sm font-semibold text-silver">Three draws each month · Two winners per draw</p>
      <p className="mt-1 text-sm text-mute">Enter each draw separately. Claim one extra ticket per draw every UTC day.</p>
    </div>
    <nav className="grid grid-cols-3 gap-2" aria-label="Select a giveaway">
      {dates.map(slot => {
        const row = rows.find(r => r.slug === slot.slug);
        if (!row) return null;
        const selected = slug === slot.slug;
        const upcoming = now < row.startsAt;
        const active = isOpen(row, now);
        const label = upcoming ? "Opens" : active ? "Through" : "Closed";
        const date = upcoming ? row.startsAt : new Date(row.endsAt.getTime() - 1);
        const style = "rounded-xl border px-2 py-3 text-center " + (selected ? "border-blue bg-blue/10 text-blue-2" :
          upcoming ? "border-line-2 text-dim" : "border-line-2 text-silver hover:border-blue");
        const content = <><span className="block text-xs font-semibold uppercase tracking-wider">Draw {slot.slot}</span>
          <span className="mt-1 block text-sm font-bold">{label} {shortDate(date)}</span>
          <span className="mt-1 block text-xs">{selected ? "Selected" : active ? "Enter →" : upcoming ? "Upcoming" : "View"}</span></>;
        return upcoming ? <span key={slot.id} className={style}>{content}</span> :
          <Link key={slot.id} href={path + drawQuery(slot.slug)} aria-current={selected ? "page" : undefined} className={style}>{content}</Link>;
      })}
    </nav>
    {!rows.some(r => isOpen(r, now)) && <Link className="block text-blue-2 underline" href={path}>See the current giveaway</Link>}
  </section>;
}
