"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CHALLENGE_DIFFICULTIES, completedSetDays, dailySet, dayProgress, type Challenge } from "@/lib/training/daily";
import { earnedAchievements, type AchievementKey } from "@/lib/training/achievements";
import { formatScore, type TrainingRecord } from "@/lib/training/kinds";
import { BOARDS, BOARD_IDS, type BoardId } from "@/lib/training/leaderboard";
import { WEEKLY_GOAL_DEFAULT, WEEKLY_GOAL_MAX, WEEKLY_GOAL_MIN, streaks, utcDay } from "@/lib/training/stats";
import { DIFFICULTIES, type Difficulty } from "@/tools/training/recoil.logic";
import { LOCAL_DIFFICULTY_KEY, LOCAL_GOAL_KEY, clearLocal, isSignedIn, readLocal } from "@/tools/training/record";
import { TrainingOverview } from "./TrainingOverview";

type Summary = { records: TrainingRecord[]; achievements: { key: AchievementKey; unlockedAt?: string }[]; profile: { leaderboardOptIn: boolean; weeklyGoal: number } };
type Board = { label: string; week: string; entries: { rank: number; resultId: string; name: string; score: number; at: string }[]; canModerate: boolean };

const post = (url: string, body: unknown) => fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function challengeHref(c: Challenge, d: Difficulty): string {
  return c.id === "recoil" ? `${c.href}&difficulty=${d}` : c.href;
}

export default function TrainingHub() {
  const [today, setToday] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [signed, setSigned] = useState<boolean | null>(null);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const isIn = await isSignedIn();
    setSigned(isIn);
    if (isIn) {
      const r = await fetch("/api/training/results", { credentials: "same-origin", cache: "no-store" }).catch(() => null);
      if (r?.ok) { setData((await r.json()) as Summary); setError(null); return; }
      setError("Could not load your account history. Showing this browser’s history instead.");
    }
    const records = readLocal();
    let goal = WEEKLY_GOAL_DEFAULT;
    try { goal = Number(localStorage.getItem(LOCAL_GOAL_KEY)) || WEEKLY_GOAL_DEFAULT; } catch { /* storage unavailable */ }
    setData({ records, achievements: earnedAchievements(records).map((key) => ({ key })), profile: { leaderboardOptIn: false, weeklyGoal: goal } });
  }, []);

  useEffect(() => {
    setToday(utcDay(Date.now()));
    try { const d = localStorage.getItem(LOCAL_DIFFICULTY_KEY); if (d && d in DIFFICULTIES) setDifficulty(d as Difficulty); } catch { /* storage unavailable */ }
    void load();
    const again = () => void load();
    window.addEventListener("cs2p:training-recorded", again);
    window.addEventListener("focus", again);
    return () => { window.removeEventListener("cs2p:training-recorded", again); window.removeEventListener("focus", again); };
  }, [load]);

  const chooseDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    try { localStorage.setItem(LOCAL_DIFFICULTY_KEY, d); } catch { /* storage unavailable */ }
  };

  const setGoal = async (n: number) => {
    const g = Math.min(WEEKLY_GOAL_MAX, Math.max(WEEKLY_GOAL_MIN, Math.round(n) || WEEKLY_GOAL_DEFAULT));
    if (signed) { const r = await post("/api/training/profile", { weeklyGoal: g }); if (!r.ok) { setError("Could not save your goal."); return; } }
    else { try { localStorage.setItem(LOCAL_GOAL_KEY, String(g)); } catch { /* storage unavailable */ } }
    setData((d) => (d ? { ...d, profile: { ...d.profile, weeklyGoal: g } } : d));
  };

  if (!today || !data) {
    return <p className="text-sm text-mute" aria-busy="true">Loading today’s challenges and your progress…</p>;
  }

  const set = dailySet(today);
  const prog = dayProgress(today, data.records, difficulty);
  const setStreak = streaks(completedSetDays(data.records, difficulty), today);

  return (
    <div className="grid min-w-0 gap-8">
      <section aria-labelledby="daily-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="daily-h" className="text-2xl font-bold">Today’s daily challenges</h2>
            <p className="mt-1 text-sm text-mute"><time dateTime={today}>{today}</time> (UTC) · <span data-testid="daily-count">{prog.count} of {set.length}</span> done · daily-set streak at this difficulty: {setStreak.current} {setStreak.current === 1 ? "day" : "days"} (best {setStreak.longest})</p>
          </div>
          <fieldset className="flex flex-wrap gap-1.5" aria-label="Challenge difficulty">
            <legend className="sr-only">Difficulty</legend>
            {CHALLENGE_DIFFICULTIES.map((d) => (
              <button key={d} type="button" aria-pressed={difficulty === d} onClick={() => chooseDifficulty(d)} className={`btn btn-sm ${difficulty === d ? "btn-primary" : "btn-ghost"}`}>{DIFFICULTIES[d].label}</button>
            ))}
          </fieldset>
        </div>
        {prog.complete && <p className="mt-3 rounded-xl border border-ok bg-[rgba(74,222,128,.08)] px-4 py-3 text-sm font-semibold text-ok" role="status">Daily set complete at {DIFFICULTIES[difficulty].label}. A new set starts at 00:00 UTC.</p>}
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {set.map((c) => {
            const done = prog.done[c.id];
            return (
              <li key={c.id} className={`panel p-4 ${done ? "border-ok" : ""}`} data-testid={`challenge-${c.id}`} data-done={done ? "yes" : "no"}>
                <p className="flex items-center justify-between gap-2"><span className="display font-semibold text-silver">{c.title}</span>{done ? <span className="badge badge-ok">Done</span> : <span className="badge">To do</span>}</p>
                <p className="mt-1 text-sm text-[#cdd8ea]">{c.task}</p>
                <p className="mt-1 text-sm text-mute">Goal ({DIFFICULTIES[difficulty].label}): {c.goal[difficulty]}</p>
                <Link href={challengeHref(c, difficulty)} className="btn btn-ghost btn-sm mt-3" rel="nofollow">{done ? "Play again" : "Start"}</Link>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="progress-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="progress-h" className="text-2xl font-bold">Your progress</h2>
          <div className="flex items-end gap-2">
            <div>
              <label className="label" htmlFor="tr-goal">Weekly goal (sessions)</label>
              <input id="tr-goal" className="input w-28" type="number" min={WEEKLY_GOAL_MIN} max={WEEKLY_GOAL_MAX} defaultValue={data.profile.weeklyGoal} key={data.profile.weeklyGoal} onBlur={(e) => void setGoal(Number(e.target.value))} />
            </div>
          </div>
        </div>
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
        <p className="mt-1 text-sm text-mute">
          {signed ? <>Signed in: results are saved to your account after a plausibility check, and also kept in this browser. <Link href="/dashboard?tab=notifications" className="text-blue-2 underline underline-offset-2">Daily training reminder</Link> (optional).</> : <>Not signed in: results stay in this browser only. <Link href="/signin?next=/training" className="text-blue-2 underline underline-offset-2">Sign in with Steam</Link> to keep them across devices and unlock account achievements.</>}
        </p>
        <div className="mt-4">
          <TrainingOverview records={data.records} today={today} weeklyGoal={data.profile.weeklyGoal} achievements={data.achievements} scope={signed ? "account" : "browser"} />
        </div>
        {!signed && data.records.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => { clearLocal(); void load(); }}>Delete this browser’s training history</button>
        )}
      </section>

      <Leaderboard signed={!!signed} optedIn={data.profile.leaderboardOptIn} onOptChange={(v) => setData((d) => (d ? { ...d, profile: { ...d.profile, leaderboardOptIn: v } } : d))} />
    </div>
  );
}

function Leaderboard({ signed, optedIn, onOptChange }: { signed: boolean; optedIn: boolean; onOptChange: (v: boolean) => void }) {
  const [board, setBoard] = useState<BoardId>("reaction");
  const [data, setData] = useState<Board | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async (b: BoardId) => {
    const r = await fetch(`/api/training/leaderboard?board=${b}`, { cache: "no-store" }).catch(() => null);
    setData(r?.ok ? ((await r.json()) as Board) : null);
  }, []);
  useEffect(() => { void load(board); }, [board, load]);

  const toggle = async () => {
    const r = await post("/api/training/profile", { leaderboardOptIn: !optedIn });
    if (!r.ok) { setMsg("Could not change your leaderboard setting."); return; }
    onOptChange(!optedIn);
    setMsg(!optedIn ? "You are on the weekly leaderboards from now on, under your Steam name." : "You have left the leaderboards. Your entries are no longer shown.");
    void load(board);
  };
  const hide = async (resultId: string) => {
    const reason = window.prompt("Reason for hiding this entry (recorded in the audit log):");
    if (!reason || reason.trim().length < 3) return;
    const r = await post("/api/admin/training/hide", { resultId, reason });
    setMsg(r.ok ? "Entry hidden and audited." : "Could not hide the entry (two-factor verification may be required).");
    void load(board);
  };
  const kind = BOARDS[board].kind;

  return (
    <section aria-labelledby="lb-h">
      <h2 id="lb-h" className="text-2xl font-bold">Weekly leaderboards (opt-in)</h2>
      <p className="mt-1 max-w-3xl text-sm text-mute">Only players who switch this on are listed, by Steam name, with their best result of the week (from Monday 00:00 UTC). Results that fail our plausibility checks are never saved, and staff can hide entries. Hardware affects these numbers, so treat them as friendly comparison, not a ranking of skill.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="lb-board">Board</label>
          <select id="lb-board" className="select" value={board} onChange={(e) => setBoard(e.target.value as BoardId)}>
            {BOARD_IDS.map((b) => <option key={b} value={b}>{BOARDS[b].label}</option>)}
          </select>
        </div>
        {signed ? (
          <button type="button" className={`btn btn-sm ${optedIn ? "btn-ghost" : "btn-primary"}`} onClick={() => void toggle()} aria-pressed={optedIn}>{optedIn ? "Leave the leaderboards" : "Show me on the leaderboards"}</button>
        ) : <p className="text-sm text-mute"><Link href="/signin?next=/training" className="text-blue-2 underline underline-offset-2">Sign in</Link> to join (optional).</p>}
      </div>
      {msg && <p className="mt-2 text-sm text-mute" role="status">{msg}</p>}
      {!data ? <p className="mt-3 text-sm text-mute">Leaderboard unavailable right now.</p> : data.entries.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-line-2 p-4 text-sm text-mute">No opted-in results on this board yet this week (week of {data.week}).</p>
      ) : (
        <div className="table-wrap mt-3">
          <table className="table">
            <caption className="sr-only">{data.label}, week of {data.week}</caption>
            <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Best</th><th scope="col">Date (UTC)</th>{data.canModerate && <th scope="col">Staff</th>}</tr></thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.resultId}>
                  <td className="mono">{e.rank}</td>
                  <td className="break-words">{e.name}</td>
                  <td className="mono">{formatScore(kind, e.score)}</td>
                  <td className="mono">{e.at}</td>
                  {data.canModerate && <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => void hide(e.resultId)}>Hide</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
