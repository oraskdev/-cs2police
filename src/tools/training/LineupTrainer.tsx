"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LINEUPS, quizMaps } from "@/content/lineups";
import { GRENADE_LABEL, LINEUP_MAP_NAME, type GrenadeType, type LineupMap } from "@/content/lineups/types";
import { track } from "@/components/client-ui";
import { buildLineupQuiz, filterLineups, projection, type LineupQuestion } from "./lineups.logic";
import { LineupPlot } from "./LineupPlot";
import { LineupDetails } from "./LineupDetails";
import { recordTraining, type RecordOutcome } from "./record";
import { AcademyLink, SaveNote } from "./SaveNote";

type Mode = "study" | "quiz";
type Phase = "setup" | "question" | "answered" | "done";
const LENGTHS = [5, 10, 15];

/** `fixedMap` locks the trainer to one map (used on /maps/[map]/training); it must be one of quizMaps(type). */
export default function LineupTrainer({ type, fixedMap }: { type: GrenadeType; fixedMap?: string }) {
  const maps = useMemo(() => quizMaps(type), [type]);
  const [map, setMap] = useState(fixedMap && maps.includes(fixedMap) ? fixedMap : maps[0]);
  const [mode, setMode] = useState<Mode>("study");
  const [length, setLength] = useState(10);
  const [studyIndex, setStudyIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("setup");
  const [quiz, setQuiz] = useState<LineupQuestion[]>([]);
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);
  const startedAt = useRef(0);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("map");
    if (m && maps.includes(m) && !fixedMap) setMap(m);
  }, [maps, fixedMap]);

  const pool = useMemo(() => filterLineups(LINEUPS, { map, type }), [map, type]);
  const proj = useMemo(() => projection(LINEUPS.filter((l) => l.map === map)), [map]);
  const byId = useMemo(() => new Map(pool.map((l) => [l.id, l])), [pool]);
  const mapName = LINEUP_MAP_NAME[map as LineupMap] ?? map;
  const label = GRENADE_LABEL[type].toLowerCase();

  const start = useCallback(() => {
    setQuiz(buildLineupQuiz(pool, length, Math.random));
    setQi(0); setPicked(null); setCorrect(0); setOutcome(null);
    startedAt.current = performance.now();
    setPhase("question");
  }, [pool, length]);

  const q = quiz[qi];
  const answer = useCallback((o: string) => {
    if (phase !== "question" || !q) return;
    setPicked(o);
    if (o === q.answer) setCorrect((c) => c + 1);
    setPhase("answered");
  }, [phase, q]);

  const next = () => {
    if (qi + 1 < quiz.length) { setQi(qi + 1); setPicked(null); setPhase("question"); return; }
    setPhase("done");
    const durationMs = Math.round(performance.now() - startedAt.current);
    track("tool_complete", type === "smoke" ? "cs2-smoke-lineup-trainer" : "cs2-flashbang-lineup-trainer", { map, questions: quiz.length });
    void recordTraining({ kind: "lineups", score: correct, durationMs, detail: { map, type, asked: quiz.length } }).then(setOutcome);
  };

  useEffect(() => { if (phase === "answered") nextRef.current?.focus(); }, [phase]);
  useEffect(() => {
    if (phase !== "question" || !q) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.ctrlKey || e.metaKey || e.altKey || tag === "INPUT" || tag === "SELECT") return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) { e.preventDefault(); answer(q.options[n - 1]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, q, answer]);

  const setup = (
    <div className="grid gap-4 sm:grid-cols-3">
      {!fixedMap && <div>
        <label className="label" htmlFor={`lt-${type}-map`}>Map</label>
        <select id={`lt-${type}-map`} className="select" value={map} onChange={(e) => { setMap(e.target.value); setStudyIndex(0); setPhase("setup"); }}>
          {maps.map((m) => <option key={m} value={m}>{LINEUP_MAP_NAME[m as LineupMap]} ({filterLineups(LINEUPS, { map: m, type }).length})</option>)}
        </select>
      </div>}
      <div>
        <label className="label" htmlFor={`lt-${type}-mode`}>Mode</label>
        <select id={`lt-${type}-mode`} className="select" value={mode} onChange={(e) => { setMode(e.target.value as Mode); setPhase("setup"); }}>
          <option value="study">Study: browse every lineup</option>
          <option value="quiz">Quiz: name the lineup</option>
        </select>
      </div>
      {mode === "quiz" && (
        <div>
          <label className="label" htmlFor={`lt-${type}-len`}>Questions</label>
          <select id={`lt-${type}-len`} className="select" value={length} onChange={(e) => setLength(Number(e.target.value))}>
            {LENGTHS.map((n) => <option key={n} value={n}>{Math.min(n, pool.length)} questions</option>)}
          </select>
        </div>
      )}
    </div>
  );

  let body: React.ReactNode;
  if (mode === "study") {
    const l = pool[Math.min(studyIndex, pool.length - 1)];
    body = l ? (
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <LineupPlot proj={proj} all={pool} selected={l} onSelect={(x) => setStudyIndex(pool.indexOf(x))} label={`Top-down plot of ${pool.length} ${label} lineups on ${mapName}. Selected: ${l.name}, thrown from the blue dot to the yellow circle.`} />
        <div className="min-w-0">
          <p className="text-sm text-mute">Lineup <span className="mono text-silver">{pool.indexOf(l) + 1}</span> of {pool.length}</p>
          <div className="mt-2"><LineupDetails l={l} /></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStudyIndex((i) => (i - 1 + pool.length) % pool.length)}>Previous</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStudyIndex((i) => (i + 1) % pool.length)}>Next</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setMode("quiz"); setPhase("setup"); }}>Quiz me on these</button>
          </div>
          <label className="label mt-4" htmlFor={`lt-${type}-pick`}>Jump to a lineup</label>
          <select id={`lt-${type}-pick`} className="select" value={l.id} onChange={(e) => setStudyIndex(pool.findIndex((x) => x.id === e.target.value))}>
            {pool.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
      </div>
    ) : <p className="mt-4 text-sm text-mute">No {label} lineups for this map in the dataset.</p>;
  } else if (phase === "setup") {
    body = (
      <div className="mt-4">
        <p className="text-sm text-mute">Each question draws one {label} lineup on the plot: where the thrower stands (blue) and where it lands (yellow). Pick its name from four options, with a click or the keys 1 to 4.</p>
        <button type="button" className="btn btn-primary mt-3" onClick={start}>Start quiz</button>
      </div>
    );
  } else if (phase === "done") {
    body = (
      <div className="mt-4" aria-live="polite">
        <p className="eyebrow">{mapName} {label} quiz complete</p>
        <p className="display mt-2 text-4xl font-bold text-white" data-testid="lineup-score">{correct} / {quiz.length}</p>
        <SaveNote outcome={outcome} />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={start}>Play again</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setMode("study"); setPhase("setup"); }}>Study the lineups</button>
        </div>
      </div>
    );
  } else if (q) {
    const l = byId.get(q.lineupId)!;
    const answered = phase === "answered";
    body = (
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <LineupPlot proj={proj} all={pool} selected={l} label={`Question ${qi + 1}: a ${label} lineup on ${mapName}, thrown from the blue dot to the yellow circle.`} />
        <div className="min-w-0">
          <p className="text-sm text-mute">Question <span className="mono text-silver">{qi + 1}</span> of {quiz.length} · score <span className="mono text-silver">{correct}</span></p>
          <h2 id={`lt-${type}-q`} className="display mt-1 text-lg font-semibold">Which lineup is this?</h2>
          <div role="group" aria-labelledby={`lt-${type}-q`} className="mt-3 grid gap-2">
            {q.options.map((o, i) => {
              const state = !answered ? "" : o === q.answer ? "border-ok bg-[rgba(74,222,128,.12)]" : o === picked ? "border-danger bg-[rgba(255,107,107,.12)]" : "opacity-60";
              return (
                <button key={o} type="button" className={`btn btn-ghost min-h-[48px] justify-start whitespace-normal py-2 text-left ${state}`} onClick={() => answer(o)} disabled={answered}>
                  <span className="mono text-xs text-dim">{i + 1}</span><span className="min-w-0 break-words">{o}</span>
                  {answered && o === q.answer && <span className="ml-auto text-xs font-bold text-ok">Correct answer</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3" aria-live="polite">
            {answered && (
              <>
                <p className={`font-semibold ${picked === q.answer ? "text-ok" : "text-danger"}`}>{picked === q.answer ? "Correct." : `Not quite. It is ${q.answer}.`}</p>
                <div className="mt-2"><LineupDetails l={l} hideName /></div>
              </>
            )}
          </div>
          <button ref={nextRef} type="button" className="btn btn-primary mt-3" disabled={!answered} onClick={next}>{qi + 1 >= quiz.length ? "See result" : "Next question"}</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {setup}
      {body}
      <p className="mt-5 rounded-xl border border-line-2 bg-[rgba(66,141,255,.08)] px-4 py-3 text-sm leading-relaxed text-[#cdd8ea]">
        <strong className="text-silver">Real community lineups, shown as data.</strong> Positions, aim angles and notes come from the MIT-licensed CS2-annotations project. The plot is drawn from those numbers only, with no map image, so use it for direction and distance and the notes for the exact spot. Nothing here connects to the game.
      </p>
      <AcademyLink />
    </div>
  );
}
