"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MAPS, getMap } from "@/content/maps";
import { track } from "@/components/client-ui";
import { MapSchematic } from "./MapSchematic";
import { recordTraining, type RecordOutcome } from "../training/record";
import { AcademyLink, SaveNote } from "../training/SaveNote";
import { EMPTY_PROGRESS, applyAnswer, buildQuiz, scorePct, type QuizProgress, type QuizQuestion } from "./callouts.logic";

type Phase = "setup" | "question" | "answered" | "done";
const LENGTHS = [10, 20, 0] as const;

/** `fixedMap` locks the quiz to one map (used on /maps/[map]/training); otherwise the player picks the map. */
export default function CalloutTrainer() {
  return <CalloutQuiz />;
}

export function CalloutQuiz({ fixedMap }: { fixedMap?: string }) {
  const [slug, setSlug] = useState(fixedMap && getMap(fixedMap) ? fixedMap : "mirage");
  const [length, setLength] = useState<number>(10);
  const [phase, setPhase] = useState<Phase>("setup");
  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [progress, setProgress] = useState<QuizProgress>(EMPTY_PROGRESS);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const firstOptRef = useRef<HTMLButtonElement | null>(null);
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);
  const startedAt = useRef(0);

  // Pre-select the day's challenge from the URL, e.g. /cs2-callout-trainer?map=nuke&n=10.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const m = p.get("map"), n = Number(p.get("n"));
    if (m && getMap(m) && !fixedMap) setSlug(m);
    if ((LENGTHS as readonly number[]).includes(n) && p.has("n")) setLength(n);
  }, [fixedMap]);
  const map = getMap(slug) ?? MAPS[0];
  const q = quiz[index];

  const start = useCallback(() => {
    const m = getMap(slug) ?? MAPS[0];
    setQuiz(buildQuiz(m, length === 0 ? m.callouts.length : length, Math.random));
    setIndex(0);
    setPicked(null);
    setProgress(EMPTY_PROGRESS);
    setOutcome(null);
    startedAt.current = performance.now();
    setPhase("question");
  }, [slug, length]);

  const answer = useCallback((option: string) => {
    if (phase !== "question" || !q) return;
    setPicked(option);
    setProgress((p) => applyAnswer(p, option === q.answer));
    setPhase("answered");
  }, [phase, q]);

  const next = useCallback(() => {
    if (phase !== "answered") return;
    if (index + 1 >= quiz.length) {
      setPhase("done");
      track("tool_complete", "cs2-callout-trainer", { map: slug, questions: quiz.length });
      void recordTraining({ kind: "callouts", score: progress.correct, durationMs: Math.round(performance.now() - startedAt.current), detail: { map: slug, asked: progress.asked, bestStreak: progress.bestStreak } }).then(setOutcome);
    } else {
      setIndex((i) => i + 1);
      setPicked(null);
      setPhase("question");
    }
  }, [phase, index, quiz.length, slug, progress]);

  useEffect(() => {
    if (phase === "answered") nextRef.current?.focus();
    if (phase === "question" && index > 0) firstOptRef.current?.focus();
  }, [phase, index]);

  useEffect(() => {
    if (phase !== "question") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const n = Number(e.key);
      if (q && n >= 1 && n <= q.options.length) { e.preventDefault(); answer(q.options[n - 1]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, q, answer]);

  if (phase === "setup" || !q) {
    return (
      <div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!fixedMap && <div>
            <label className="label" htmlFor="ct-map">Map</label>
            <select id="ct-map" className="select" value={slug} onChange={(e) => setSlug(e.target.value)}>
              {MAPS.map((m) => <option key={m.slug} value={m.slug}>{m.name} ({m.callouts.length} callouts)</option>)}
            </select>
          </div>}
          <div>
            <label className="label" htmlFor="ct-len">Questions</label>
            <select id="ct-len" className="select" value={length} onChange={(e) => setLength(Number(e.target.value))}>
              {LENGTHS.map((n) => <option key={n} value={n}>{n === 0 ? `Every callout (${map.callouts.length})` : `${n} questions`}</option>)}
            </select>
          </div>
        </div>
        <p className="hint">One zone on our schematic is highlighted each time. Pick its callout from four options with a click, a tap or the keys 1 to 4.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={start}>Start quiz</button>
          <Link href={`/maps/${map.slug}`} className="btn btn-ghost">Study {map.name} first</Link>
        </div>
        <AcademyLink />
      </div>
    );
  }

  if (phase === "done") {
    const pct = scorePct(progress);
    return (
      <div aria-live="polite">
        <p className="eyebrow">{map.name} · quiz complete</p>
        <p className="display mt-2 text-4xl font-bold text-white">{progress.correct} / {progress.asked}<span className="ml-3 text-xl font-medium text-mute">{pct}%</span></p>
        <p className="mt-2 text-[#cdd8ea]">Longest streak: <span className="mono font-semibold text-silver">{progress.bestStreak}</span> correct in a row.</p>
        <SaveNote outcome={outcome} />
        <p className="mt-2 max-w-2xl text-sm text-mute">{pct === 100 ? "A clean run. Try a longer quiz or another map." : "Review the callouts you missed on the map page, then run it again. Questions are drawn in a new random order each time."}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={start}>Play again</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPhase("setup")}>{fixedMap ? "Change length" : "Change map"}</button>
          <Link href={`/maps/${map.slug}`} className="btn btn-ghost">{map.name} callout list</Link>
        </div>
      </div>
    );
  }

  const answered = phase === "answered";
  const correct = picked === q.answer;
  const target = map.callouts.find((c) => c.id === q.targetId);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-mute"><span className="font-semibold text-silver">{map.name}</span> · question <span className="mono text-silver">{index + 1}</span> of {quiz.length}</p>
        <p className="flex flex-wrap gap-2 text-sm">
          <span className="badge badge-blue">Score {progress.correct}/{progress.asked}</span>
          <span className="badge">Streak {progress.streak}</span>
          <span className="badge">Best {progress.bestStreak}</span>
        </p>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0"><MapSchematic map={map} quiz={{ targetId: q.targetId, reveal: answered }} /></div>
        <div className="min-w-0">
          <h2 id="ct-q" className="display text-lg font-semibold">Which callout is the highlighted zone?</h2>
          <p className="mt-1 text-sm text-mute">The highlighted zone is marked with a question mark{target ? ` in the ${target.area} part of the schematic` : ""}.</p>
          <div role="group" aria-labelledby="ct-q" className="mt-3 grid gap-2 xs:grid-cols-2 lg:grid-cols-1">
            {q.options.map((o, i) => {
              const isAnswer = o === q.answer;
              const isPicked = o === picked;
              const state = !answered ? "" : isAnswer ? "border-ok bg-[rgba(74,222,128,.12)]" : isPicked ? "border-danger bg-[rgba(255,107,107,.12)]" : "opacity-60";
              return (
                <button key={o} ref={i === 0 ? firstOptRef : undefined} type="button" onClick={() => answer(o)} className={`btn btn-ghost min-h-[48px] justify-start whitespace-normal py-2 text-left ${state}`}>
                  <span className="mono text-xs text-dim">{i + 1}</span>
                  <span className="min-w-0 break-words">{o}</span>
                  {answered && isAnswer && <span className="ml-auto text-xs font-bold text-ok">Correct answer</span>}
                  {answered && isPicked && !isAnswer && <span className="ml-auto text-xs font-bold text-danger">Your pick</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 min-h-[92px]" aria-live="polite">
            {answered && target && (
              <>
                <p className={`font-semibold ${correct ? "text-ok" : "text-danger"}`}>{correct ? "Correct." : `Not quite. It is ${q.answer}.`}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#cdd8ea]">{target.description}</p>
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={next} disabled={!answered}>{index + 1 >= quiz.length ? "See result" : "Next question"}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setPhase("setup")}>Quit</button>
          </div>
        </div>
      </div>
    </div>
  );
}
