"use client";

import { useEffect, useState } from "react";

const TOTAL = 20;
const AT_ONCE = 5;
const STEPS = ["Opening channel", "Resolving identity", "Packaging report", "Stamping reference"];

const REASON_LABEL: Record<string, string> = {
  aim_hacking: "AIM HACKING",
  wall_hacking: "WALL HACKING",
  other_hacking: "OTHER CHEATING",
  griefing: "GRIEFING",
  abusive_comms: "ABUSIVE COMMUNICATION",
};

function cplRef() {
  let digits = "";
  for (let i = 0; i < 18; i++) digits += Math.floor(Math.random() * 10);
  return `CPL${digits}`;
}

type Slot = { ref: string; phase: number };

export function MassReportRun({ steamId, reason, name }: { steamId: string; reason: string; name?: string | null }) {
  const [persona, setPersona] = useState(name?.trim() || "");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [done, setDone] = useState<{ ref: string }[]>([]);
  const [left, setLeft] = useState(TOTAL);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (persona || !steamId) return;
    let stop = false;
    fetch("/api/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: steamId, bareVanity: true }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (stop) return;
        const n = j?.profile?.summary?.personaName;
        if (typeof n === "string" && n.trim()) setPersona(n.trim());
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [persona, steamId]);

  useEffect(() => {
    const queue = Array.from({ length: TOTAL }, () => cplRef());
    let active: Slot[] = [];
    let filed: { ref: string }[] = [];
    let timer = 0;
    const fill = () => {
      while (active.length < AT_ONCE && queue.length) {
        active.push({ ref: queue.shift()!, phase: 0 });
      }
    };
    fill();
    setSlots(active.map((s) => ({ ...s })));
    setLeft(queue.length);

    timer = window.setInterval(() => {
      const next: Slot[] = [];
      for (const slot of active) {
        if (slot.phase + 1 >= STEPS.length) filed = [...filed, { ref: slot.ref }];
        else next.push({ ref: slot.ref, phase: slot.phase + 1 });
      }
      active = next;
      fill();
      setSlots(active.map((s) => ({ ...s })));
      setDone(filed);
      setLeft(queue.length);
      if (!active.length && !queue.length) {
        window.clearInterval(timer);
        setFinished(true);
      }
    }, 700);

    return () => window.clearInterval(timer);
  }, []);

  const reasonLine = REASON_LABEL[reason] ?? reason.replaceAll("_", " ").toUpperCase();
  const profileLine = persona ? `${persona} ${steamId}` : steamId;
  const filedCount = done.length;

  return (
    <section className="panel relative overflow-hidden p-5 sm:p-6" aria-label="Mass report">
      <style>{`
        @keyframes wave-scan { 0% { transform: translateY(-120%); opacity: 0; } 20% { opacity: .85; } 100% { transform: translateY(280%); opacity: 0; } }
        @keyframes wave-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        @keyframes wave-spin { to { transform: rotate(360deg); } }
        .wave-scan { animation: wave-scan 1.4s ease-in-out infinite; }
        .wave-in { animation: wave-in .35s ease both; }
        .wave-spin { animation: wave-spin 1.1s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .wave-scan, .wave-in, .wave-spin { animation: none; }
        }
      `}</style>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Mass report</p>
          <h2 className="mt-1 text-2xl font-bold md:text-3xl">{finished ? "Mass report complete" : "Filing reports"}</h2>
        </div>
        <p className="text-sm text-[#cdd8ea]">{filedCount} / {TOTAL} filed · {Math.min(AT_ONCE, slots.length)} at a time</p>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-blue-400 transition-all duration-700" style={{ width: `${(filedCount / TOTAL) * 100}%` }} />
      </div>

      {slots.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {slots.map((slot) => (
            <article key={slot.ref} className="wave-in relative overflow-hidden rounded-xl border border-blue-400/40 bg-blue-500/10 p-3">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-blue-300/30 to-transparent wave-scan" />
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-100">
                <span className="wave-spin inline-block h-3 w-3 rounded-full border-2 border-blue-200 border-t-transparent" />
                {STEPS[Math.min(slot.phase, STEPS.length - 1)]}
              </div>
              <p className="mt-3 font-mono text-[11px] leading-relaxed text-blue-50">Ref {slot.ref}</p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-blue-300 transition-all duration-700" style={{ width: `${((slot.phase + 1) / STEPS.length) * 100}%` }} />
              </div>
            </article>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {done.map((item) => (
            <article key={item.ref} className="wave-in rounded-xl border border-green-500/40 bg-green-500/10 p-3 text-xs leading-relaxed whitespace-pre-line text-emerald-50">
              {`Report Successful!\nReference: ${item.ref}\nProfile: ${profileLine}\nReason: ${reasonLine}`}
            </article>
          ))}
        </div>
      )}
      {left > 0 && <p className="mt-3 text-xs text-dim">{left} waiting for a free slot.</p>}
    </section>
  );
}
