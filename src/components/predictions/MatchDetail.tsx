import type { Locale } from "@/i18n/config";
import { predictionText } from "@/i18n/predictions";
import type { Forecast } from "@/lib/predictions/guessfc";
import type { fixtures } from "@/lib/predictions/fixtures";

type Game = Awaited<ReturnType<typeof fixtures>>[number];
type Value = string | number | null | undefined;

function Compare({ left, label, right }: { left: Value; label: string; right: Value }) {
  if (left == null && right == null) return null;
  return (
    <div dir="ltr" className="grid grid-cols-[1fr_1.5fr_1fr] items-center gap-1 border-t border-line px-3 py-2 text-sm tabular-nums first:border-0">
      <bdi className="font-semibold text-cyan-200">{left ?? "—"}</bdi>
      <bdi className="text-center text-xs text-mute">{label}</bdi>
      <bdi className="text-end font-semibold text-amber-200">{right ?? "—"}</bdi>
    </div>
  );
}

export function RecentResults({ game, locale }: { game: Game; locale: Locale }) {
  const t = predictionText[locale];
  const teams = game.teams;
  if (!teams.some(team => team.series.length)) return null;
  const summary = teams.map(({ form }) =>
    form.length ? form.filter(Boolean).length + " / " + form.length : null,
  );
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="mb-4 overflow-hidden rounded-lg border border-line bg-black/15">
      <Compare left={summary[0]} label={t.seriesWins} right={summary[1]} />
      <details className="border-t border-line p-3 text-xs">
        <summary className="cursor-pointer font-semibold text-blue-2">{t.recent} · 30d</summary>
        <div dir="ltr" className="mt-2 grid gap-4 sm:grid-cols-2">
          {teams.map(team => (
            <div key={team.id} className="min-w-0">
              <bdi className="font-bold">{team.name}</bdi>
              {!team.series.length && <p>—</p>}
              {team.series.map(row => (
                <div key={row.at + row.opponent} className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-2">
                  <time className="text-mute" dateTime={row.at}>{date.format(new Date(row.at))}</time>
                  <bdi>{row.opponent}</bdi>
                  <span className={row.win ? "text-emerald-300" : "text-rose-300"}>
                    {row.win ? "✓" : "×"} {row.score ?? (row.win ? t.win : t.loss)}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

export function MatchDetail({ read, locale }: { read: Forecast; locale: Locale }) {
  const t = predictionText[locale];
  const [a,b] = read.sides ?? [];
  const h = read.headToHead;
  const c = read.chances;
  const rate = (v: Value) => v == null ? null : v + "%";
  const rank = (v: Value) => v == null ? null : "#" + v;
  const confidence = read.confidenceScore == null ? read.confidence : read.confidenceScore + "/100";
  return (
    <>
      {(read.predictedScore || confidence || c) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
          {[
            [t.projected, read.predictedScore && read.predictedScore.teamA + " – " + read.predictedScore.teamB],
            [t.confidence, confidence],
            [t.decider, rate(c?.decider)],
          ].map(([label, value]) => value && (
            <div key={label} className="rounded-lg border border-line bg-black/20 p-3">
              <p className="text-xs text-mute">{label}</p>
              <bdi dir="ltr" className="mt-1 block text-xl font-bold tabular-nums">{value}</bdi>
            </div>
          ))}
        </div>
      )}
      {(a && b || h || c || read.perMap != null || !!read.commonOpponents?.length) && (
        <div className="overflow-hidden rounded-lg border border-line bg-black/15">
          <Compare left={read.names[0]} label="CS2" right={read.names[1]} />
          <Compare left={rank(a?.rank)} label={t.rank} right={rank(b?.rank)} />
          <Compare left={a?.rating} label={t.rating} right={b?.rating} />
          <Compare left={rate(a?.winRate10)} label={t.winRate} right={rate(b?.winRate10)} />
          <Compare left={a?.mapRecord} label={t.record} right={b?.mapRecord} />
          <Compare left={a?.streak} label={t.streak} right={b?.streak} />
          <Compare left={a?.strengthOfSchedule} label={t.strength} right={b?.strengthOfSchedule} />
          {h && <Compare left={h.winsA} label={t.h2h + " · " + h.played} right={h.winsB} />}
          {read.perMap != null && <Compare left={rate(read.perMap)} label={t.map} right={rate(+(100-read.perMap).toFixed(1))} />}
          {c && <Compare left={rate(c.sweepA)} label={t.sweep} right={rate(c.sweepB)} />}
          {!!read.commonOpponents?.length && (
            <details className="border-t border-line">
              <summary className="cursor-pointer p-3 text-sm text-blue-2">{t.common}</summary>
              {read.commonOpponents.map((o,i) => <Compare key={i} left={o.teamA} label={o.name} right={o.teamB} />)}
            </details>
          )}
        </div>
      )}
      {!!read.paths?.length && <div className="space-y-2 text-sm">
        <h4 className="font-bold">{t.paths} (EN)</h4>
        {read.paths.map((text,i) => <p key={i} lang="en" dir="ltr" className="text-silver">{text}</p>)}
      </div>}
    </>
  );
}
