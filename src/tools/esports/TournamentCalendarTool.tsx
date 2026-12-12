"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TournamentCalendar, type CalendarData } from "@/components/esports/TournamentCalendar";

type Data = CalendarData & { available: boolean; lastRefreshed?: string | null };

/** Reads the cached calendar (/api/esports/tournaments, database only) that also powers /esports/tournaments. */
export default function TournamentCalendarTool() {
  return <div className="live-tool-list"><TournamentCalendarToolContent /></div>;
}

function TournamentCalendarToolContent() {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { fetch("/api/esports/tournaments").then((r) => r.json()).then(setD).catch(() => setFailed(true)); }, []);
  if (failed) return <p role="alert" className="text-danger">Could not load the calendar. Check your connection.</p>;
  if (!d) return <p className="text-mute" role="status">Loading tournaments…</p>;
  return (
    <div>
      {!d.available
        ? <p role="status" className="rounded-lg border border-dashed border-line-2 p-4 text-mute">Schedule loads after the first data refresh. Nothing is shown until real tournaments from PandaScore are stored.</p>
        : <TournamentCalendar data={d} limit={12} />}
      <p className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/esports/tournaments" className="text-blue-2 underline underline-offset-4">Full tournament calendar</Link>
        <Link href="/esports" className="text-blue-2 underline underline-offset-4">Match schedule and results</Link>
      </p>
      <p className="mt-2 text-xs text-dim">Data: <a href="https://pandascore.co/" target="_blank" rel="noopener" className="underline underline-offset-2">PandaScore</a>{d.lastRefreshed ? ` · last refreshed ${d.lastRefreshed.slice(0, 16).replace("T", " ")} UTC` : ""}</p>
    </div>
  );
}
