"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import { TRIALS, isAnticipation, randomDelay, summarize } from "./reaction.logic";
import { recordTraining, type RecordOutcome } from "../training/record";
import { AcademyLink, SaveNote } from "../training/SaveNote";

type Phase = "idle" | "waiting" | "go" | "early" | "result" | "done";

const PHASE_STYLE: Record<Phase, string> = {
  idle: "border-line-2 bg-[#0c1524]",
  waiting: "border-[#7a2d3a] bg-[#3a1820]",
  go: "border-[#4ade80] bg-[#14532d]",
  early: "border-[#7a5b10] bg-[#3a2c08]",
  result: "border-blue bg-[#12233c]",
  done: "border-blue bg-[#12233c]",
};

export default function ReactionTimeTest() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [times, setTimes] = useState<number[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const timesRef = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raf = useRef<number | null>(null);
  const shownAt = useRef(0);
  const setStart = useRef(0);
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);

  const go = useCallback((p: Phase) => { phaseRef.current = p; setPhase(p); }, []);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    if (raf.current) cancelAnimationFrame(raf.current);
    timer.current = null;
    raf.current = null;
  };
  useEffect(() => clear, []);

  const arm = useCallback(() => {
    clear();
    go("waiting");
    timer.current = setTimeout(() => {
      go("go");
      // Start the clock on the next animation frame, which is close to when the colour change is painted.
      shownAt.current = performance.now();
      raf.current = requestAnimationFrame((t) => { shownAt.current = t; });
    }, randomDelay());
  }, [go]);

  const act = useCallback(() => {
    const now = performance.now();
    const p = phaseRef.current;
    if (p === "idle" && timesRef.current.length === 0) { setStart.current = now; setOutcome(null); }
    if (p === "idle" || p === "result" || p === "early") { arm(); return; }
    if (p === "done") { timesRef.current = []; setTimes([]); setLast(null); setOutcome(null); setStart.current = now; arm(); return; }
    if (p === "waiting") { clear(); go("early"); return; }
    if (p === "go") {
      const ms = Math.max(0, Math.round(now - shownAt.current));
      if (isAnticipation(ms)) { go("early"); return; }
      const next = [...timesRef.current, ms];
      timesRef.current = next;
      setTimes(next);
      setLast(ms);
      if (next.length >= TRIALS) {
        go("done");
        track("tool_complete", "reaction-time-test");
        const avg = summarize(next)?.average ?? 0;
        void recordTraining({ kind: "reaction", score: avg, durationMs: Math.round(now - setStart.current), detail: { times: next } }).then(setOutcome);
      }
      else go("result");
    }
  }, [arm, go]);

  const summary = summarize(times);
  const trial = Math.min(times.length + 1, TRIALS);
  const headline =
    phase === "idle" ? "Start the test" :
    phase === "waiting" ? "Wait for green…" :
    phase === "go" ? "CLICK NOW" :
    phase === "early" ? "Too early" :
    phase === "result" ? `${last} ms` :
    `Average ${summary?.average ?? 0} ms`;
  const sub =
    phase === "idle" ? "Click, tap, or press Space or Enter. Five trials." :
    phase === "waiting" ? "Do not click yet. The panel will turn green and say CLICK NOW." :
    phase === "go" ? "Click, tap or press Space as fast as you can." :
    phase === "early" ? "That was before the change, so it does not count. Click to retry this trial." :
    phase === "result" ? `Trial ${times.length} of ${TRIALS} recorded. Click for the next one.` :
    "All five trials done. Click to run the test again.";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-mute">Trial <span className="mono font-semibold text-silver">{phase === "done" ? TRIALS : trial}</span> of {TRIALS}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clear(); timesRef.current = []; setTimes([]); setLast(null); go("idle"); }} disabled={phase === "idle" && times.length === 0}>Reset</button>
      </div>
      <button
        type="button"
        onPointerDown={(e) => { if (e.button === 0 || e.pointerType !== "mouse") { e.preventDefault(); e.currentTarget.focus(); act(); } }}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); act(); } }}
        onClick={(e) => e.preventDefault()}
        className={`flex min-h-[260px] w-full cursor-pointer touch-manipulation select-none flex-col items-center justify-center rounded-xl border-2 px-4 py-8 text-center md:min-h-[320px] ${PHASE_STYLE[phase]}`}
        aria-describedby="rt-help"
      >
        <span className="display text-3xl font-bold text-white md:text-5xl">{headline}</span>
        <span className="mt-3 max-w-md text-sm text-[#dbe5f5] md:text-base">{sub}</span>
      </button>
      <p id="rt-help" className="hint">The signal is a colour change together with a change of text, so it does not rely on colour alone. Nothing moves or flashes repeatedly.</p>
      <p className="sr-only" role="status" aria-live="assertive">{phase === "go" ? "Click now" : phase === "early" ? "Too early, trial not counted" : phase === "result" ? `${last} milliseconds` : phase === "done" && summary ? `Finished. Average ${summary.average} milliseconds, best ${summary.best} milliseconds.` : ""}</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <h2 className="display text-base font-semibold">Your trials</h2>
          <ol className="mt-2 grid grid-cols-5 gap-2">
            {Array.from({ length: TRIALS }, (_, i) => (
              <li key={i} className="rounded-lg border border-line bg-[#0c1524] px-1 py-2 text-center">
                <span className="block text-[0.7rem] uppercase tracking-wider text-dim">#{i + 1}</span>
                <span className="mono block text-sm font-semibold text-silver">{times[i] !== undefined ? `${times[i]}` : "–"}</span>
                <span className="block text-[0.7rem] text-dim">ms</span>
              </li>
            ))}
          </ol>
        </div>
        <div aria-live="polite">
          <h2 className="display text-base font-semibold">Result</h2>
          {summary ? (
            <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
              {[["Average", summary.average], ["Best", summary.best], ["Slowest", summary.worst]].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-line bg-[#0c1524] px-1 py-2">
                  <dt className="text-[0.7rem] uppercase tracking-wider text-dim">{k}</dt>
                  <dd className="mono text-lg font-bold text-silver">{v}<span className="text-xs font-normal text-dim"> ms</span></dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-mute">Your average, best and slowest times appear here after the first trial.</p>
          )}
          {phase === "done" && summary && <p className="mt-2 text-sm text-mute">Spread between best and slowest: <span className="mono text-silver">{summary.spread} ms</span>. A small spread means you were consistent.</p>}
          {phase === "done" && <SaveNote outcome={outcome} />}
        </div>
      </div>
      <p className="mt-5 rounded-xl border border-line-2 bg-[rgba(66,141,255,.08)] px-4 py-3 text-sm leading-relaxed text-[#cdd8ea]">
        <strong className="text-silver">Read this number as relative, not absolute.</strong> Your browser, display and mouse or touchscreen each add delay that this page cannot measure, typically tens of milliseconds in total. Compare your results with your own earlier results on the same device, not with numbers from other people or other hardware.
      </p>
      <AcademyLink />
    </div>
  );
}
