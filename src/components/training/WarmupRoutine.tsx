"use client";
import { useEffect, useRef, useState } from "react";

export type WarmupStep = { id: string; title: string; minutes: number; detail: string; href?: string; linkLabel?: string };

const today = () => new Date().toISOString().slice(0, 10);

/**
 * A checklist with a countdown timer per step. Progress is kept in this browser only (localStorage, per map and UTC
 * day) and nothing is sent anywhere. The steps happen in the game or on other pages; this only keeps time and order.
 */
export default function WarmupRoutine({ mapSlug, steps }: { mapSlug: string; steps: WarmupStep[] }) {
  const key = `cs2p.warmup.${mapSlug}`;
  const [done, setDone] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "null") as { day: string; done: string[] } | null;
      if (raw && raw.day === today() && Array.isArray(raw.done)) setDone(raw.done.filter((d) => steps.some((s) => s.id === d)));
    } catch { /* ignore broken storage */ }
  }, [key, steps]);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const save = (next: string[]) => {
    setDone(next);
    try { localStorage.setItem(key, JSON.stringify({ day: today(), done: next })); } catch { /* storage full or blocked */ }
  };
  const toggle = (id: string) => save(done.includes(id) ? done.filter((d) => d !== id) : [...done, id]);
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; setActive(null); };
  const start = (s: WarmupStep) => {
    stop();
    setActive(s.id);
    setLeft(s.minutes * 60);
    timer.current = setInterval(() => {
      setLeft((v) => {
        if (v <= 1) { if (timer.current) clearInterval(timer.current); timer.current = null; setActive(null); setDone((d) => { const next = d.includes(s.id) ? d : [...d, s.id]; try { localStorage.setItem(key, JSON.stringify({ day: today(), done: next })); } catch { /* ignore */ } return next; }); return 0; }
        return v - 1;
      });
    }, 1000);
  };
  const total = steps.reduce((n, s) => n + s.minutes, 0);
  const mmss = (v: number) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-mute">About <span className="mono text-silver">{total}</span> minutes · <span className="mono text-silver">{done.length}</span> of {steps.length} done today</p>
        {done.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { stop(); save([]); }}>Reset</button>}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#0a121f]" aria-hidden="true"><div className="h-full bg-blue transition-all" style={{ width: `${(done.length / steps.length) * 100}%` }} /></div>
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => {
          const isDone = done.includes(s.id);
          return (
            <li key={s.id} className={`panel p-4 ${isDone ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-start gap-3">
                <input id={`wu-${s.id}`} type="checkbox" className="mt-1 h-5 w-5" checked={isDone} onChange={() => toggle(s.id)} />
                <div className="min-w-0 flex-1">
                  <label htmlFor={`wu-${s.id}`} className="font-semibold text-silver">{i + 1}. {s.title} <span className="mono text-xs font-normal text-dim">{s.minutes} min</span></label>
                  <p className="mt-1 text-sm leading-relaxed text-[#cdd8ea]">{s.detail}</p>
                  {s.href && <a href={s.href} className="mt-1 inline-block text-sm text-blue-2 underline underline-offset-2">{s.linkLabel ?? "Open"}</a>}
                </div>
                <div className="shrink-0">
                  {active === s.id
                    ? <button type="button" className="btn btn-primary btn-sm mono" onClick={stop} aria-live="polite" aria-label={`Stop timer, ${mmss(left)} left`}>{mmss(left)} · stop</button>
                    : <button type="button" className="btn btn-ghost btn-sm" onClick={() => start(s)}>Start {s.minutes}:00</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="hint">Progress is saved in this browser for today only. The timer just keeps time; nothing here connects to the game.</p>
    </div>
  );
}
