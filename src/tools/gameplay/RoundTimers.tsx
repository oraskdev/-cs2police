"use client";
import { useEffect, useRef, useState } from "react";
import { NumberField } from "@/components/client-ui";
import { TIMER_SOURCES, TIMERS_VERIFIED_ON, TIMES, TIMINGS } from "./timers.data";
import { bombPhase, canDefuse, crossedMark, formatClock, phaseText, remainingSeconds, type BombPhase } from "./timers.logic";
import { SectionTitle, SourceLink, Verified, useCompleteOnce, usePrefersReducedMotion } from "./ui";

const SLUG = "cs2-round-timers";
const PRESETS = [
  { id: "bomb", label: "C4 timer", seconds: TIMES.bombTimer },
  { id: "round", label: "Round time", seconds: Math.floor(TIMES.roundTime) },
  { id: "freeze", label: "Freeze time", seconds: TIMES.freezeTime },
  { id: "molotov", label: "Molotov", seconds: TIMES.molotovFlame },
  { id: "zeus", label: "Zeus recharge", seconds: TIMES.zeusRecharge },
] as const;
const PHASE_COLOR: Record<BombPhase, string> = { safe: "var(--color-ok)", "kit-only": "var(--color-warn)", "too-late": "var(--color-danger)", exploded: "var(--color-danger)" };
const GROUPS = ["Round", "Bomb", "Utility", "Match"] as const;

export default function RoundTimers() {
  const reduced = usePrefersReducedMotion();
  const [presetId, setPresetId] = useState<(typeof PRESETS)[number]["id"]>("bomb");
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number>(preset.seconds);
  const [announce, setAnnounce] = useState("");
  const prev = useRef<number>(preset.seconds);
  const complete = useCompleteOnce(SLUG);
  const isBomb = presetId === "bomb";

  const [left, setLeft] = useState<number | "">(12);
  const [travel, setTravel] = useState<number | "">(0);
  const [kit, setKit] = useState(false);

  useEffect(() => {
    if (startedAt === null) return;
    const total = preset.seconds;
    const tick = () => {
      const r = remainingSeconds(total, startedAt, performance.now());
      const mark = crossedMark(prev.current, r, isBomb ? undefined : [total, 10, 5, 0]);
      if (mark !== null) {
        setAnnounce(mark === 0 ? (isBomb ? "Bomb exploded." : `${preset.label} finished.`) : isBomb ? `${mark} seconds. ${phaseText(bombPhase(mark))}.` : `${mark} seconds left.`);
      }
      prev.current = r;
      setRemaining(r);
      if (r <= 0) setStartedAt(null);
    };
    // Reduced motion: update once per second instead of ten times, so nothing appears to animate.
    const id = window.setInterval(tick, reduced ? 1000 : 100);
    return () => window.clearInterval(id);
  }, [startedAt, preset.seconds, preset.label, isBomb, reduced]);

  function start() {
    prev.current = preset.seconds + 0.001;
    setRemaining(preset.seconds);
    setAnnounce(`${preset.label} started: ${preset.seconds} seconds.`);
    setStartedAt(performance.now());
    complete();
  }
  function stop() {
    setStartedAt(null);
    setAnnounce(`Stopped at ${formatClock(remaining, true)}.`);
  }
  function reset(id = presetId) {
    const p = PRESETS.find((x) => x.id === id)!;
    setStartedAt(null);
    setRemaining(p.seconds);
    prev.current = p.seconds;
    setAnnounce("");
  }

  const running = startedAt !== null;
  const phase = bombPhase(remaining);
  const pct = Math.max(0, Math.min(100, (remaining / preset.seconds) * 100));
  const verdict = left === "" ? null : canDefuse(left, kit, travel === "" ? 0 : travel);
  const other = left === "" ? null : canDefuse(left, !kit, travel === "" ? 0 : travel);

  return (
    <div>
      <SectionTitle>Practice timer</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="tm-preset">Timer</label>
          <select id="tm-preset" className="select" value={presetId} onChange={(e) => { const id = e.target.value as typeof presetId; setPresetId(id); reset(id); }}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label} — {formatClock(p.seconds)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {running
            ? <button type="button" className="btn btn-danger" onClick={stop}>Stop</button>
            : <button type="button" className="btn btn-primary" onClick={start}>Start</button>}
          <button type="button" className="btn btn-ghost" onClick={() => reset()}>Reset</button>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-ink-2 p-4">
        <p className="mono text-5xl font-semibold text-silver" aria-hidden="true">{formatClock(remaining, !reduced)}</p>
        <div
          className="mt-3 h-3 w-full overflow-hidden rounded-full bg-ink"
          role="progressbar" aria-label={`${preset.label} remaining`} aria-valuemin={0} aria-valuemax={preset.seconds} aria-valuenow={Math.ceil(remaining)} aria-valuetext={`${Math.ceil(remaining)} seconds left`}
        >
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: isBomb ? PHASE_COLOR[phase] : "var(--color-blue)" }} />
        </div>
        {isBomb && (
          <>
            <p className="mt-3 font-semibold text-silver">{phaseText(phase)}</p>
            <ul className="mt-2 grid gap-1 text-sm text-mute sm:grid-cols-2">
              <li>Without a kit ({TIMES.defuseNoKit} s): <span className="font-semibold text-silver">{remaining >= TIMES.defuseNoKit ? `start within ${formatClock(remaining - TIMES.defuseNoKit, true)}` : "no longer possible"}</span></li>
              <li>With a kit ({TIMES.defuseKit} s): <span className="font-semibold text-silver">{remaining >= TIMES.defuseKit ? `start within ${formatClock(remaining - TIMES.defuseKit, true)}` : "no longer possible"}</span></li>
            </ul>
          </>
        )}
        <p className="sr-only" role="status" aria-live="polite">{announce}</p>
      </div>
      <p className="hint">Runs on your device’s clock for practice away from the game. It is not connected to CS2 and cannot read a live match. Screen readers hear the key marks only (for the bomb: 30, 20, 15, 10, 5 and 0 seconds).</p>

      <SectionTitle>Can I still defuse?</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField id="tm-left" label="Seconds left on the bomb" value={left} onChange={setLeft} min={0} max={TIMES.bombTimer} step={0.5} suffix="s" />
        <NumberField id="tm-travel" label="Seconds until you can start defusing" value={travel} onChange={setTravel} min={0} max={TIMES.bombTimer} step={0.5} suffix="s" hint="Running to the bomb, clearing the site, waiting out fire." />
      </div>
      <label className="mt-3 flex min-h-11 items-center gap-3 text-sm text-mute" htmlFor="tm-kit">
        <input id="tm-kit" type="checkbox" className="h-5 w-5" checked={kit} onChange={(e) => setKit(e.target.checked)} />
        I have a defuse kit
      </label>
      <div className="mt-3 rounded-xl border border-line bg-ink-2 p-4" aria-live="polite">
        {!verdict || !other ? <p className="text-sm text-dim">Enter the time left on the bomb.</p> : (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <span className={`badge ${verdict.possible ? "badge-ok" : "badge-danger"}`}>{verdict.possible ? "Yes" : "No"}</span>
              <span className="font-semibold text-silver">{verdict.possible ? `Defuse finishes with ${verdict.margin.toFixed(1)} s to spare.` : `The bomb explodes ${Math.abs(verdict.margin).toFixed(1)} s before the defuse would finish.`}</span>
            </p>
            <p className="mt-2 text-sm text-mute">{left} s left − {travel === "" ? 0 : travel} s to get there − {verdict.needed} s defuse {kit ? "with" : "without"} a kit = {verdict.margin.toFixed(1)} s.</p>
            <p className="mt-1 text-sm text-mute">{kit ? "Without a kit" : "With a kit"} the answer would be <span className="font-semibold text-silver">{other.possible ? "yes" : "no"}</span> ({other.margin.toFixed(1)} s).</p>
          </>
        )}
      </div>

      <SectionTitle>CS2 competitive timings</SectionTitle>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Verified round, bomb and utility timings for CS2 Competitive and Premier</caption>
          <thead><tr><th scope="col">Timer</th><th scope="col">Value</th><th scope="col">Details</th><th scope="col">Source</th></tr></thead>
          <tbody>
            {GROUPS.flatMap((g) => TIMINGS.filter((t) => t.group === g)).map((t) => (
              <tr key={t.name}>
                <th scope="row" className="text-left font-semibold text-silver"><span className="block text-xs font-normal text-dim">{t.group}</span>{t.name}</th>
                <td className="mono whitespace-nowrap font-semibold text-silver">{t.display}</td>
                <td className="min-w-[14rem] text-mute">{t.detail}</td>
                <td className="text-xs">{t.source === "cfg" ? "Game config" : t.source === "convars" ? "Convar default" : t.source === "notes" ? "Release notes" : "Community wiki"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Not listed on purpose: smoke grenade duration and flashbang, HE and decoy fuse or effect times. Valve does not publish them and guides disagree, so they are left out rather than guessed.</p>
      <Verified date={TIMERS_VERIFIED_ON}>
        Sources: <SourceLink {...TIMER_SOURCES.cfg} />; <SourceLink {...TIMER_SOURCES.convars} />; <SourceLink {...TIMER_SOURCES.notes} />; <SourceLink {...TIMER_SOURCES.wiki} />. Community servers can change any of these values.
      </Verified>
    </div>
  );
}
