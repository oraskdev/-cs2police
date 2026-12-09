"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import {
  ARENA, DIFFICULTIES, DIFFICULTY_IDS, PATTERNS, PATTERN_IDS, applyDelta, deviation, grade, intervalMs, recoilAt, recoilOffsets, scoreSpray,
  type Difficulty, type PatternId, type Pt, type SprayScore,
} from "./recoil.logic";
import { recordTraining, type RecordOutcome } from "./record";
import { AcademyLink, SaveNote } from "./SaveNote";

type Variant = "recoil" | "spray";
type Phase = "setup" | "ready" | "firing" | "done";
const MIN_RECORD_BULLETS = 5;

const TARGET: Pt = { x: ARENA.w / 2, y: 340 };
const START: Pt = { x: ARENA.w / 2, y: 70 };

const COPY: Record<Variant, { start: string; ready: string; label: string }> = {
  recoil: {
    start: "Start drill",
    ready: "Hold the left mouse button (or keep a finger down) to fire. Pull against the climb to keep the white crosshair on the blue target. Let go to stop.",
    label: "Recoil control drill area. A crosshair drifts upward while you fire; move the mouse down and sideways to keep it on the target.",
  },
  spray: {
    start: "Start trace",
    ready: "Hold the left mouse button (or keep a finger down) and follow the moving yellow marker along the guide path. Let go to stop.",
    label: "Spray pattern trace area. A marker moves along the compensation path while you fire; follow it with your cursor.",
  },
};

export default function SprayDrill({ variant }: { variant: Variant }) {
  const [pattern, setPattern] = useState<PatternId>(variant === "recoil" ? "climb" : "rifle");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [sens, setSens] = useState(1);
  const [guide, setGuide] = useState(true);
  const [phase, setPhase] = useState<Phase>("setup");
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<(SprayScore & { devs: number[] }) | null>(null);
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);
  const [note, setNote] = useState("");

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<Phase>("setup");
  const cfg = useRef({ pattern, difficulty, sens, guide });
  useEffect(() => { cfg.current = { pattern, difficulty, sens, guide }; }, [pattern, difficulty, sens, guide]);
  const comp = useRef<Pt>({ x: 0, y: 0 });
  const offsets = useRef<Pt[]>(recoilOffsets(pattern, difficulty));
  const devs = useRef<number[]>([]);
  const shots = useRef<Pt[]>([]);
  const t0 = useRef(0);
  const raf = useRef<number | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const finishRef = useRef<() => void>(() => {});
  const loopRef = useRef<() => void>(() => {});

  const go = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  // Pre-select the day's challenge settings from the URL (e.g. /cs2-recoil-control-trainer?pattern=rifle&difficulty=hard).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p = q.get("pattern"), d = q.get("difficulty");
    if (p && (PATTERN_IDS as string[]).includes(p)) setPattern(p as PatternId);
    if (d && (DIFFICULTY_IDS as string[]).includes(d)) setDifficulty(d as Difficulty);
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = wrap.clientWidth, cssH = (cssW * ARENA.h) / ARENA.w;
    if (canvas.width !== Math.round(cssW * dpr)) { canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr); }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const k = (cssW / ARENA.w) * dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = "#0a121f";
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);
    const c = cfg.current;
    const tol = DIFFICULTIES[c.difficulty].tolerance;
    const off = offsets.current;
    const ph = phaseRef.current;
    const elapsed = ph === "firing" ? performance.now() - t0.current : 0;
    const iv = intervalMs(c.pattern, c.difficulty);
    const r = ph === "firing" ? recoilAt(off, iv, elapsed) : ph === "done" ? off[Math.max(0, devs.current.length - 1)] : { x: 0, y: 0 };

    const dot = (p: Pt, rad: number, fill: string) => { ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
    const ring = (p: Pt, rad: number, stroke: string, w = 2) => { ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); };

    if (variant === "recoil") {
      // Uncompensated pattern preview (where bullets would go without pulling down).
      if (c.guide) off.forEach((o) => dot({ x: TARGET.x + o.x, y: TARGET.y + o.y }, 2.5, "rgba(230,237,247,.22)"));
      ring(TARGET, tol, "#428dff", 3);
      dot(TARGET, 3, "#428dff");
      shots.current.forEach((s) => dot(s, 3.5, "#ffcc4d"));
      const x = TARGET.x + r.x + comp.current.x, y = TARGET.y + r.y + comp.current.y;
      ctx.strokeStyle = "#e6edf7"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 12); ctx.stroke();
    } else {
      const showPath = c.guide || ph === "done";
      if (showPath) {
        ctx.setLineDash([4, 6]); ctx.strokeStyle = "rgba(230,237,247,.35)"; ctx.lineWidth = 2; ctx.beginPath();
        off.forEach((o, i) => { const p = { x: START.x - o.x, y: START.y - o.y }; if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
        ctx.stroke(); ctx.setLineDash([]);
        off.forEach((o) => dot({ x: START.x - o.x, y: START.y - o.y }, 2.5, "rgba(230,237,247,.4)"));
      }
      ring(START, 8, "#428dff");
      if (ph === "firing" && c.guide) { const m = { x: START.x - r.x, y: START.y - r.y }; ring(m, tol, "#ffcc4d", 2); dot(m, 4, "#ffcc4d"); }
      shots.current.forEach((s) => dot(s, 3, "#4ade80"));
      const cur = { x: START.x + comp.current.x, y: START.y + comp.current.y };
      ring(cur, 6, "#e6edf7", 2);
      dot(cur, 2, "#e6edf7");
    }
  }, [variant]);

  useEffect(() => {
    offsets.current = recoilOffsets(pattern, difficulty, 1);
    if (phaseRef.current !== "firing") draw();
  }, [pattern, difficulty, guide, draw]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(wrap);
    const onLock = () => {
      const isLocked = document.pointerLockElement === canvasRef.current;
      setLocked(isLocked);
      if (!isLocked && phaseRef.current === "firing") finishRef.current();
    };
    document.addEventListener("pointerlockchange", onLock);
    return () => { ro.disconnect(); document.removeEventListener("pointerlockchange", onLock); if (raf.current) cancelAnimationFrame(raf.current); };
  }, [draw]);

  const finish = useCallback(() => {
    if (phaseRef.current !== "firing") return;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    const durationMs = Math.round(performance.now() - t0.current);
    const c = cfg.current;
    const d = devs.current.slice();
    const s = scoreSpray(d, c.pattern, c.difficulty);
    go("done");
    setResult({ ...s, devs: d.map((v) => Math.round(v * 10) / 10) });
    draw();
    if (document.pointerLockElement) document.exitPointerLock();
    if (d.length >= MIN_RECORD_BULLETS) {
      setNote(`Spray finished: ${s.score} out of 100, ${s.hits} of ${s.bullets} bullets inside the circle.`);
      track("tool_complete", variant === "recoil" ? "cs2-recoil-control-trainer" : "cs2-spray-pattern-trainer", { pattern: c.pattern, difficulty: c.difficulty });
      void recordTraining({ kind: variant, score: s.score, durationMs, detail: { pattern: c.pattern, difficulty: c.difficulty, devs: d.map((v) => Math.round(v * 10) / 10) } }).then(setOutcome);
    } else {
      setNote(`Only ${d.length} ${d.length === 1 ? "bullet" : "bullets"} fired. Hold for at least ${MIN_RECORD_BULLETS} bullets to record a result.`);
    }
  }, [draw, variant]);

  const loop = useCallback(() => {
    if (phaseRef.current !== "firing") return;
    const c = cfg.current;
    const iv = intervalMs(c.pattern, c.difficulty);
    const off = offsets.current;
    const due = Math.min(off.length, Math.floor((performance.now() - t0.current) / iv) + 1);
    while (devs.current.length < due) {
      const i = devs.current.length;
      devs.current.push(deviation(off[i], comp.current));
      shots.current.push(variant === "recoil"
        ? { x: TARGET.x + off[i].x + comp.current.x, y: TARGET.y + off[i].y + comp.current.y }
        : { x: START.x + comp.current.x, y: START.y + comp.current.y });
    }
    draw();
    if (devs.current.length >= off.length) { finish(); return; }
    raf.current = requestAnimationFrame(() => loopRef.current());
  }, [draw, finish, variant]);
  useEffect(() => { finishRef.current = finish; loopRef.current = loop; }, [finish, loop]);

  const arm = () => {
    setResult(null); setOutcome(null); setNote(""); comp.current = { x: 0, y: 0 }; shots.current = []; devs.current = [];
    go("ready");
    draw();
    const canvas = canvasRef.current;
    // Pointer Lock keeps the cursor inside the drill so long pulls do not hit the screen edge. Optional.
    if (canvas && typeof canvas.requestPointerLock === "function" && window.matchMedia?.("(pointer: fine)").matches) {
      try { const p = canvas.requestPointerLock() as unknown; if (p instanceof Promise) p.catch(() => {}); } catch { /* not available */ }
    }
    canvas?.focus();
  };

  const startFire = () => {
    const c = cfg.current;
    offsets.current = recoilOffsets(c.pattern, c.difficulty, variant === "recoil" ? (Math.random() * 2 ** 31) >>> 0 : 1);
    comp.current = { x: 0, y: 0 }; devs.current = []; shots.current = [];
    t0.current = performance.now();
    go("firing");
    raf.current = requestAnimationFrame(() => loopRef.current());
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== "ready") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    if (!document.pointerLockElement) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
    last.current = { x: e.clientX, y: e.clientY };
    startFire();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ph = phaseRef.current;
    if (ph !== "firing" && ph !== "ready") return;
    const w = wrapRef.current?.clientWidth ?? ARENA.w;
    let dx: number, dy: number;
    if (document.pointerLockElement === e.currentTarget) { dx = e.movementX; dy = e.movementY; }
    else { const l = last.current ?? { x: e.clientX, y: e.clientY }; dx = e.clientX - l.x; dy = e.clientY - l.y; last.current = { x: e.clientX, y: e.clientY }; }
    if (ph === "firing") comp.current = applyDelta(comp.current, dx, dy, cfg.current.sens, w);
  };
  const onPointerUp = () => { if (phaseRef.current === "firing") finish(); };

  const busy = phase === "ready" || phase === "firing";
  const tol = DIFFICULTIES[difficulty].tolerance;

  return (
    <div>
      <p className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(255,204,77,.08)] px-4 py-3 text-sm leading-relaxed text-[#f3e3b5]" data-testid="illustrative-warning">
        <strong className="text-[#ffe08a]">Illustrative training pattern, not the exact in-game spray.</strong> Every pattern here is drawn by CS2Police from a simple formula to train the motion of pulling against recoil. We have not found per-bullet spray data with a clear licence, so none of these patterns claims to match any Counter-Strike 2 weapon.
      </p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="sr-only">Drill settings</legend>
        <div>
          <label className="label" htmlFor={`${variant}-pattern`}>Pattern</label>
          <select id={`${variant}-pattern`} className="select" value={pattern} onChange={(e) => setPattern(e.target.value as PatternId)}>
            {PATTERN_IDS.map((p) => <option key={p} value={p}>{PATTERNS[p].label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${variant}-diff`}>Difficulty</label>
          <select id={`${variant}-diff`} className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            {DIFFICULTY_IDS.map((d) => <option key={d} value={d}>{DIFFICULTIES[d].label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${variant}-sens`}>Drill sensitivity: <span className="mono">{sens.toFixed(2)}×</span></label>
          <input id={`${variant}-sens`} type="range" min={0.25} max={3} step={0.05} value={sens} onChange={(e) => setSens(Number(e.target.value))} className="w-full" />
        </div>
        <div className="flex items-end">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-silver">
            <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />
            <span>{variant === "recoil" ? "Show the pattern preview" : "Show the guide path (off = from memory)"}</span>
          </label>
        </div>
      </fieldset>
      <p className="hint">{PATTERNS[pattern].blurb} {DIFFICULTIES[difficulty].blurb}</p>

      <div ref={wrapRef} className="relative mx-auto mt-3 w-full max-w-[760px] overflow-hidden rounded-xl border border-line-2 bg-[#0a121f]" style={{ aspectRatio: `${ARENA.w} / ${ARENA.h}` }}>
        <canvas
          ref={canvasRef}
          tabIndex={-1}
          className={`absolute inset-0 h-full w-full touch-none select-none outline-none ${busy ? "cursor-none" : ""}`}
          role="img"
          aria-label={COPY[variant].label}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />
        {(phase === "setup" || phase === "done") && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-[rgba(10,18,31,.86)] p-3 text-center">
            {phase === "done" && result && (
              <p className="text-sm text-[#cdd8ea]"><span className="display text-2xl font-bold text-white" data-testid="spray-score">{result.score}</span><span className="text-mute"> / 100</span> · {grade(result.score)} · {result.hits}/{result.bullets} in the circle</p>
            )}
            <button type="button" className="btn btn-primary" onClick={arm}>{phase === "done" ? "Go again" : COPY[variant].start}</button>
          </div>
        )}
        {phase === "ready" && (
          <p className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg bg-[rgba(10,18,31,.8)] p-2 text-center text-sm text-[#cdd8ea]">{COPY[variant].ready}{locked ? " Press Escape to release the mouse." : ""}</p>
        )}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{phase === "ready" ? COPY[variant].ready : note}</p>
      {phase !== "done" && note && <p className="mt-2 text-sm text-mute">{note}</p>}

      {phase === "done" && result && (
        <div className="mt-4 rounded-xl border border-line bg-[rgba(15,24,38,.7)] p-4">
          <h2 className="display text-base font-semibold">Spray result</h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            {[["Score", `${result.score} / 100`], ["Bullets fired", `${result.fired} of ${result.bullets}`], ["Inside the circle", `${result.hits}`], ["Average deviation", `${result.meanDev} units`]].map(([k, v]) => (
              <div key={k}><dt className="text-dim">{k}</dt><dd className="mono font-semibold text-silver">{v}</dd></div>
            ))}
          </dl>
          <DeviationBars devs={result.devs} tolerance={tol} />
          {result.fired >= MIN_RECORD_BULLETS ? <SaveNote outcome={outcome} /> : <p className="mt-2 text-sm text-mute">{note}</p>}
        </div>
      )}

      <p className="mt-5 rounded-xl border border-line-2 bg-[rgba(66,141,255,.08)] px-4 py-3 text-sm leading-relaxed text-[#cdd8ea]">
        <strong className="text-silver">Browser practice only.</strong> This drill runs entirely in this tab. It sends no input to any program, does not connect to or read Counter-Strike 2, and contains no macro, script or automation of any kind. It needs a mouse, trackpad or touchscreen; there is no keyboard-only version because the exercise is a pointer movement.
      </p>
      <AcademyLink />
    </div>
  );
}

/** Per-bullet deviation as a simple bar chart, with a text summary for screen readers. */
function DeviationBars({ devs, tolerance }: { devs: number[]; tolerance: number }) {
  if (!devs.length) return null;
  const W = 600, H = 120, max = Math.max(tolerance * 4, ...devs);
  const bw = W / devs.length;
  const worst = devs.indexOf(Math.max(...devs));
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="h-auto w-full" role="img" aria-label={`Deviation per bullet. ${devs.filter((d) => d <= tolerance).length} of ${devs.length} bullets inside the ${tolerance}-unit circle. Largest miss was bullet ${worst + 1} at ${devs[worst]} units.`}>
        <line x1={0} x2={W} y1={H - (tolerance / max) * H} y2={H - (tolerance / max) * H} stroke="#428dff" strokeDasharray="4 4" />
        {devs.map((d, i) => {
          const h = Math.max(1, (d / max) * H);
          return <rect key={i} x={i * bw + 1} y={H - h} width={Math.max(1, bw - 2)} height={h} fill={d <= tolerance ? "#4ade80" : "#ff6b6b"} />;
        })}
        <text x={0} y={H + 13} fill="#8fa3bf" fontSize="11">Bullet 1</text>
        <text x={W} y={H + 13} fill="#8fa3bf" fontSize="11" textAnchor="end">Bullet {devs.length}</text>
      </svg>
      <figcaption className="text-xs text-dim">Bars show how far each bullet landed from where it should have gone. Green bars are inside the hit circle (dashed line).</figcaption>
    </figure>
  );
}
