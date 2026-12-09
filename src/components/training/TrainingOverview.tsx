/** Progress summary for the hub (browser) and the dashboard (server). No hooks: pure rendering of a history. */
import { ACHIEVEMENTS, type AchievementKey } from "@/lib/training/achievements";
import { KIND_LABEL, KIND_TOOL, LOWER_IS_BETTER, TRAINING_KINDS, formatScore } from "@/lib/training/kinds";
import { monthlySeries, personalBests, scoreTrend, streaks, trainingDays, weeklyGoalProgress, weeklySeries, type Rec } from "@/lib/training/stats";
import { BarChart, LineChart, ProgressBar } from "./Charts";

export type OverviewProps = {
  records: Rec[];
  today: string;
  weeklyGoal: number;
  /** Unlocked achievements with dates (server) or just keys (browser-only history). */
  achievements: { key: AchievementKey; unlockedAt?: string }[];
  scope: "account" | "browser";
};

export function TrainingOverview({ records, today, weeklyGoal, achievements, scope }: OverviewProps) {
  const s = streaks(trainingDays(records), today);
  const pbs = personalBests(records);
  const goal = weeklyGoalProgress(records, today, weeklyGoal);
  const trendKinds = TRAINING_KINDS.filter((k) => records.filter((r) => r.kind === k).length >= 2).slice(0, 4);
  const unlocked = new Map(achievements.map((a) => [a.key, a.unlockedAt]));
  return (
    <div className="grid min-w-0 gap-6" data-testid="training-overview">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Current streak", `${s.current} ${s.current === 1 ? "day" : "days"}`], ["Longest streak", `${s.longest} ${s.longest === 1 ? "day" : "days"}`], ["Training days", String(s.days)], ["Results saved", String(records.length)]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-[#0c1524] p-3">
            <dt className="text-[0.7rem] uppercase tracking-wider text-dim">{k}</dt>
            <dd className="mono mt-1 text-lg font-bold text-silver">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-3 text-xs text-dim">{scope === "account" ? "From results saved to your account." : "From results saved in this browser."} Days are counted in UTC. {s.trainedToday ? "You have trained today." : s.current > 0 ? "Train today to keep your streak going." : ""}</p>

      <ProgressBar label={`Weekly goal: ${goal.goal} ${goal.goal === 1 ? "session" : "sessions"} (week starting Monday, UTC)`} value={goal.done} max={goal.goal} />

      <div className="grid gap-6 lg:grid-cols-2">
        <BarChart title="Sessions per week (last 8 weeks)" data={weeklySeries(records, today).map((b) => ({ label: b.label, value: b.count }))} />
        <BarChart title="Sessions per month (last 6 months)" data={monthlySeries(records, today).map((b) => ({ label: b.label, value: b.count }))} />
      </div>

      <section aria-labelledby="pb-h">
        <h3 id="pb-h" className="display text-base font-semibold">Personal bests</h3>
        {pbs.length === 0 ? <p className="mt-2 text-sm text-mute">No results yet. Finish any drill and your best appears here.</p> : (
          <div className="table-wrap mt-2">
            <table className="table">
              <thead><tr><th scope="col">Drill</th><th scope="col">Best</th><th scope="col">Set on (UTC)</th><th scope="col">Results</th></tr></thead>
              <tbody>
                {pbs.map((p) => (
                  <tr key={p.kind}>
                    <td><a className="text-blue-2 underline underline-offset-2" href={KIND_TOOL[p.kind]}>{KIND_LABEL[p.kind]}</a></td>
                    <td className="mono">{formatScore(p.kind, p.best)}{LOWER_IS_BETTER[p.kind] ? " (lower is better)" : ""}</td>
                    <td className="mono">{p.at}</td>
                    <td className="mono">{p.sessions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {trendKinds.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          {trendKinds.map((k) => <LineChart key={k} title={`${KIND_LABEL[k]}: last ${Math.min(20, records.filter((r) => r.kind === k).length)} results`} data={scoreTrend(records, k)} format={(v) => formatScore(k, v)} lowerIsBetter={LOWER_IS_BETTER[k]} />)}
        </div>
      )}

      <section aria-labelledby="ach-h">
        <h3 id="ach-h" className="display text-base font-semibold">Achievements <span className="text-sm font-normal text-mute">({unlocked.size} of {ACHIEVEMENTS.length})</span></h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ACHIEVEMENTS.map((a) => {
            const got = unlocked.has(a.key);
            const at = unlocked.get(a.key);
            return (
              <li key={a.key} className={`rounded-xl border p-3 text-sm ${got ? "border-ok bg-[rgba(74,222,128,.08)]" : "border-line opacity-70"}`}>
                <p className="font-semibold text-silver">{got ? "✓ " : ""}{a.title}<span className="sr-only">{got ? " (unlocked)" : " (locked)"}</span></p>
                <p className="mt-0.5 text-mute">{a.description}</p>
                {at && <p className="mt-0.5 text-xs text-dim">Unlocked {at.slice(0, 10)}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
