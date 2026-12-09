import Link from "next/link";
import type { SyncStatus } from "@/lib/esports/sync";

/** Provider attribution and data freshness. Shown on every esports page. */
export function EsportsCredit({ status }: { status?: SyncStatus }) {
  const at = status?.lastSuccessAt;
  return (
    <p className="mt-10 border-t border-line pt-4 text-sm text-dim">
      Data: <a href="https://pandascore.co/" target="_blank" rel="noopener" className="text-blue-2 underline underline-offset-4">PandaScore</a>.
      {at ? <> Last refreshed <time dateTime={at} className="mono">{at.slice(0, 16).replace("T", " ")} UTC</time>.</> : null}
      {" "}Schedules, results, teams and rosters only: we do not show live round-by-round statistics. Times change; check the organiser’s official channels before a match.
      {" "}<Link href="/esports" className="underline underline-offset-4">Esports schedule</Link> · <Link href="/esports/tournaments" className="underline underline-offset-4">Tournament calendar</Link>
    </p>
  );
}

export const EMPTY_SCHEDULE = "Schedule loads after the first data refresh. Nothing is shown until real fixtures from PandaScore are stored, and we never fill gaps with placeholder matches.";
