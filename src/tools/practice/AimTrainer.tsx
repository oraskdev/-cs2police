"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { track } from "@/components/client-ui";
import { recordTraining, type RecordOutcome } from "../training/record";
import { AcademyLink, SaveNote } from "../training/SaveNote";
import { DURATIONS, HISTORY_KEY, MODES, SIZES, addSession, accuracyPct, hitIndex, parseHistory, serializeHistory, sessionStats, spawnTarget, type AimDuration, type AimMode, type AimSession, type AimSize, type Target } from "./aim.logic";

type Phase = "setup" | "running" | "done";
type Live = { hits: number; misses: number; left: number };

const KEY_CHOICES = [1, 2, 3, 4];

function saveSession(s: AimSession): boolean {
  try {
    const next = addSession(parseHistory(localStorage.getItem(HISTORY_KEY)), s);
    localStorage.setItem(HISTORY_KEY, serializeHistory(next));
    return true;
  } catch { return false; }
}

export default function AimTrainer() {
  const [mode, setMode] = useState<AimMode>("gridshot");
  const [size, setSize] = useState<AimSize>("medium");
  const [duration, setDuration] = useState<AimDuration>(30);
  const [keyboard, setKeyboard] = useState(false);
  const [phase, setPhase] = useState<Phase>("setup");
  const [live, setLive] = useState<Live>({ hits: 0, misses: 0, left: 30 });
  const [result, setResult] = useState<AimSession | null>(null);
  const [saved, setSaved] = useState(true);
  const [announce, setAnnounce] = useState("");
  const [outcome, setOutcome] = useState<RecordOutcome | null>(null);
  const startedAt = useRef(0);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targets = useRef<Target[]>([]);
  const labels = useRef(new Map<number, number>());
  const hitTimes = useRef<number[]>([]);
  const misses = useRef(0);
  const nextId = useRef(1);
  const endAt = useRef(0);
  const running = useRef(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const respawn = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cfg = useRef({ mode, size, duration, keyboard });
  useEffect(() => { cfg.current = { mode, size, duration, keyboard }; }, [mode, size, duration, keyboard]);
  // Pre-select the day's challenge settings from the URL, e.g. /cs2-aim-trainer?mode=flick&duration=30.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("mode"), d = Number(q.get("duration"));
    if (m && m in MODES) setMode(m as AimMode);
    if ((DURATIONS as number[]).includes(d)) setDuration(d as AimDuration);
  }, []);

  const arena = () => {
    const el = wrapRef.current;
    return { w: el?.clientWidth ?? 320, h: el?.clientHeight ?? 300 };
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const el = wrapRef.current;
    if (!canvas || !el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a121f";
    ctx.fillRect(0, 0, w, h);
    for (const t of targets.current) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fillStyle = "#428dff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#e6edf7";
      ctx.stroke();
      const n = labels.current.get(t.id);
      if (cfg.current.keyboard && n) {
        ctx.fillStyle = "#06101f";
        ctx.font = `700 ${Math.round(t.r * 1.1)}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(n), t.x, t.y + 1);
      } else {
        ctx.beginPath();
        ctx.arc(t.x, t.y, Math.max(2, t.r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = "#e6edf7";
        ctx.fill();
      }
    }
  }, []);

  const addTarget = useCallback(() => {
    const now = performance.now();
    const t = spawnTarget(arena(), SIZES[cfg.current.size].radius, targets.current, Math.random, nextId.current++, now);
    const used = new Set(targets.current.map((x) => labels.current.get(x.id)));
    const free = KEY_CHOICES.filter((k) => !used.has(k));
    labels.current.set(t.id, free[Math.floor(Math.random() * free.length)] ?? 1);
    targets.current = [...targets.current, t];
    if (cfg.current.keyboard) setAnnounce(`Targets: ${targets.current.map((x) => labels.current.get(x.id)).join(", ")}`);
  }, []);

  const stopTimers = () => {
    if (tick.current) clearInterval(tick.current);
    if (respawn.current) clearTimeout(respawn.current);
    tick.current = null;
    respawn.current = null;
  };

  const finish = useCallback(() => {
    if (!running.current) return;
    running.current = false;
    stopTimers();
    targets.current = [];
    labels.current.clear();
    draw();
    const c = cfg.current;
    const stats = sessionStats(hitTimes.current, misses.current);
    const session: AimSession = { ...stats, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), mode: c.mode, duration: c.duration, size: c.size, input: c.keyboard ? "keyboard" : "pointer" };
    setSaved(saveSession(session));
    setResult(session);
    setPhase("done");
    setAnnounce(`Session finished. ${stats.hits} hits, ${stats.misses} misses, ${stats.accuracy} percent accuracy.`);
    track("tool_complete", "cs2-aim-trainer", { mode: c.mode, duration: c.duration });
    void recordTraining({ kind: "aim", score: stats.score, durationMs: Math.round(performance.now() - startedAt.current), detail: { mode: c.mode, size: c.size, duration: c.duration, input: session.input, hits: stats.hits, misses: stats.misses, accuracy: stats.accuracy, avgTimeToHit: stats.avgTimeToHit } }).then(setOutcome);
  }, [draw]);

  const start = useCallback(() => {
    stopTimers();
    const c = cfg.current;
    targets.current = [];
    labels.current.clear();
    hitTimes.current = [];
    misses.current = 0;
    running.current = true;
    endAt.current = performance.now() + c.duration * 1000;
    setResult(null);
    setOutcome(null);
    startedAt.current = performance.now();
    setLive({ hits: 0, misses: 0, left: c.duration });
    setPhase("running");
    if (c.mode === "reaction") respawn.current = setTimeout(() => { if (running.current) { addTarget(); draw(); } }, 600);
    else for (let i = 0; i < MODES[c.mode].targets; i++) addTarget();
    draw();
    tick.current = setInterval(() => {
      const left = Math.max(0, (endAt.current - performance.now()) / 1000);
      setLive((l) => ({ ...l, left }));
      if (left <= 0) finish();
    }, 100);
    wrapRef.current?.focus();
  }, [addTarget, draw, finish]);

  const registerHit = useCallback((index: number) => {
    const now = performance.now();
    const t = targets.current[index];
    hitTimes.current.push(Math.round(now - t.bornAt));
    labels.current.delete(t.id);
    targets.current = targets.current.filter((_, i) => i !== index);
    if (cfg.current.mode === "reaction") {
      respawn.current = setTimeout(() => { if (running.current) { addTarget(); draw(); } }, 400 + Math.random() * 800);
      if (cfg.current.keyboard) setAnnounce("Hit. Wait for the next target.");
    } else addTarget();
    setLive((l) => ({ ...l, hits: hitTimes.current.length }));
    draw();
  }, [addTarget, draw]);

  const registerMiss = useCallback(() => {
    misses.current += 1;
    setLive((l) => ({ ...l, misses: misses.current }));
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    draw();
    const ro = new ResizeObserver(() => {
      const a = { w: el.clientWidth, h: el.clientHeight };
      targets.current = targets.current.map((t) => ({ ...t, x: Math.min(Math.max(t.r, t.x), a.w - t.r), y: Math.min(Math.max(t.r, t.y), a.h - t.r) }));
      draw();
    });
    ro.observe(el);
    return () => { ro.disconnect(); running.current = false; stopTimers(); };
  }, [draw]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!running.current || cfg.current.keyboard) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const i = hitIndex(targets.current, e.clientX - rect.left, e.clientY - rect.top, e.pointerType === "touch" ? 8 : 0);
    if (i >= 0) registerHit(i); else registerMiss();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!running.current || !cfg.current.keyboard || e.repeat) return;
    if (e.key === "Escape") { finish(); return; }
    const n = Number(e.key);
    if (!KEY_CHOICES.includes(n)) return;
    e.preventDefault();
    const i = targets.current.findIndex((t) => labels.current.get(t.id) === n);
    if (i >= 0) registerHit(i); else registerMiss();
  };

  const isRunning = phase === "running";
  const acc = accuracyPct(live.hits, live.misses);

  return (
    <div>
      <fieldset disabled={isRunning} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="sr-only">Session settings</legend>
        <div>
          <label className="label" htmlFor="aim-mode">Mode</label>
          <select id="aim-mode" className="select" value={mode} onChange={(e) => setMode(e.target.value as AimMode)}>
            {(Object.keys(MODES) as AimMode[]).map((m) => <option key={m} value={m}>{MODES[m].label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="aim-size">Target size</label>
          <select id="aim-size" className="select" value={size} onChange={(e) => setSize(e.target.value as AimSize)}>
            {(Object.keys(SIZES) as AimSize[]).map((s) => <option key={s} value={s}>{SIZES[s].label} ({SIZES[s].radius * 2}px)</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="aim-dur">Session length</label>
          <select id="aim-dur" className="select" value={duration} onChange={(e) => setDuration(Number(e.target.value) as AimDuration)}>
            {DURATIONS.map((d) => <option key={d} value={d}>{d} seconds</option>)}
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-silver">
            <input type="checkbox" checked={keyboard} onChange={(e) => setKeyboard(e.target.checked)} />
            <span>Keyboard mode <span className="text-dim">(press the number on the target)</span></span>
          </label>
        </div>
      </fieldset>
      <p className="hint">{MODES[mode].blurb}{keyboard ? " In keyboard mode each target shows a number from 1 to 4: press that key to hit it. A wrong key counts as a miss. Escape ends the session." : ""}</p>

      <div className="mt-4 grid grid-cols-4 gap-2 text-center" aria-hidden={!isRunning && phase !== "done"}>
        {[["Time", `${live.left.toFixed(1)}s`], ["Hits", live.hits], ["Misses", live.misses], ["Accuracy", `${acc}%`]].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line bg-[#0c1524] px-1 py-2">
            <p className="text-[0.62rem] uppercase text-dim sm:text-[0.7rem] sm:tracking-wider">{k}</p>
            <p className="mono text-base font-bold text-silver sm:text-lg">{v}</p>
          </div>
        ))}
      </div>

      <div
        ref={wrapRef}
        tabIndex={0}
        role="group"
        aria-label={keyboard ? "Aim trainer arena, keyboard mode. Press the number shown on a target to hit it." : "Aim trainer arena. Click or tap the targets. A keyboard mode is available in the settings above."}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className={`relative mt-3 h-[320px] w-full touch-none select-none overflow-hidden rounded-xl border border-line-2 bg-[#0a121f] sm:h-[400px] md:h-[460px] ${isRunning && !keyboard ? "cursor-crosshair" : ""}`}
      >
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" role="img" aria-label="Plain dark practice area with round blue targets. No game content is shown." />
        {phase !== "running" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[rgba(10,18,31,.82)] p-4 text-center">
            {phase === "done" && result ? (
              <>
                <p className="eyebrow">Session complete</p>
                <p className="display text-4xl font-bold text-white">{result.score.toLocaleString("en-US")}<span className="ml-2 text-base font-medium text-mute">points</span></p>
                <p className="text-sm text-[#cdd8ea]">{result.hits} hits · {result.misses} misses · {result.accuracy}% accuracy{result.avgTimeToHit !== null ? ` · ${result.avgTimeToHit} ms average time to hit` : ""}</p>
              </>
            ) : (
              <p className="max-w-sm text-sm text-[#cdd8ea]">Choose your settings, then start. The clock begins straight away.</p>
            )}
            <button type="button" className="btn btn-primary" onClick={start}>{phase === "done" ? "Play again" : "Start session"}</button>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mute" role="status" aria-live="polite">{announce}</p>
        {isRunning && <button type="button" className="btn btn-ghost btn-sm" onClick={finish}>End session now</button>}
      </div>

      {phase === "done" && result && (
        <div className="mt-4 rounded-xl border border-line bg-[rgba(15,24,38,.7)] p-4" aria-live="polite">
          <h2 className="display text-base font-semibold">Session result</h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            {[["Score", result.score.toLocaleString("en-US")], ["Accuracy", `${result.accuracy}%`], ["Average time to hit", result.avgTimeToHit !== null ? `${result.avgTimeToHit} ms` : "No hits"], ["Hits", result.hits], ["Misses", result.misses], ["Setup", `${MODES[result.mode].label}, ${SIZES[result.size].label.toLowerCase()}, ${result.duration}s`]].map(([k, v]) => (
              <div key={k}><dt className="text-dim">{k}</dt><dd className="mono font-semibold text-silver break-words">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-mute">
            {saved ? "Saved in this browser only. " : <span className="text-danger" role="alert">Could not save this session (browser storage is unavailable). </span>}
            <Link href="/aim-accuracy-tracker" className="text-blue-2 underline underline-offset-2">See your progress in the Aim Accuracy Tracker</Link>.
          </p>
          <SaveNote outcome={outcome} />
        </div>
      )}

      <p className="mt-5 rounded-xl border border-line-2 bg-[rgba(66,141,255,.08)] px-4 py-3 text-sm leading-relaxed text-[#cdd8ea]">
        <strong className="text-silver">This is a generic mouse-accuracy drill.</strong> It runs on a plain background in this browser tab, does not connect to, read from or interact with Counter-Strike 2 in any way, and uses no game assets. Targets appear and disappear instantly with no animation. If a pointer is hard for you to use, switch on keyboard mode or try the <Link href="/reaction-time-test" className="text-blue-2 underline underline-offset-2">reaction time test</Link>, which works with a single key.
      </p>
      <AcademyLink />
    </div>
  );
}
