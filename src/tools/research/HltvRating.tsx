"use client";
import { useEffect, useId, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import { estimate, round2, type RatingInput } from "./hltv.logic";

const SLUG = "hltv-rating-estimator";
type Field = keyof RatingInput;
const FIELDS: { key: Field; label: string; hint?: string; decimal?: boolean }[] = [
  { key: "rounds", label: "Rounds played" },
  { key: "kills", label: "Kills" },
  { key: "deaths", label: "Deaths" },
  { key: "assists", label: "Assists", hint: "optional" },
  { key: "k1", label: "1-kill rounds" },
  { key: "k2", label: "2-kill rounds" },
  { key: "k3", label: "3-kill rounds" },
  { key: "k4", label: "4-kill rounds" },
  { key: "k5", label: "5-kill rounds (aces)" },
  { key: "adr", label: "ADR", hint: "damage per round", decimal: true },
  { key: "kast", label: "KAST %", hint: "0–100", decimal: true },
  { key: "impact", label: "Impact", hint: "optional", decimal: true },
];

const EXAMPLE: Record<Field, string> = { rounds: "24", kills: "22", deaths: "15", assists: "4", k1: "8", k2: "4", k3: "2", k4: "0", k5: "0", adr: "88.5", kast: "75", impact: "" };

export default function HltvRating() {
  const uid = useId();
  const [v, setV] = useState<Record<Field, string>>({ rounds: "", kills: "", deaths: "", assists: "", k1: "", k2: "", k3: "", k4: "", k5: "", adr: "", kast: "", impact: "" });
  const done = useRef(false);
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));
  const input: RatingInput = { rounds: num(v.rounds) ?? NaN, kills: num(v.kills) ?? NaN, deaths: num(v.deaths) ?? NaN, assists: num(v.assists), k1: num(v.k1), k2: num(v.k2), k3: num(v.k3), k4: num(v.k4), k5: num(v.k5), adr: num(v.adr), kast: num(v.kast), impact: num(v.impact) };
  const ready = v.rounds.trim() !== "" && v.kills.trim() !== "" && v.deaths.trim() !== "";
  const r = ready ? estimate(input) : null;
  const completed = !!(r?.ok && (r.r1 || r.r2));
  useEffect(() => { if (completed && !done.current) { done.current = true; track("tool_complete", SLUG); } }, [completed]);

  return (
    <div className="min-w-0">
      <p className="rounded-lg border border-line-2 p-3 text-sm text-mute"><span className="badge badge-warn mr-2">Unofficial</span>These are estimates from published formulas, not HLTV’s own numbers. HLTV’s current rating is proprietary.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {FIELDS.map((f) => (
          <div key={f.key} className="min-w-0">
            <label className="label" htmlFor={`${uid}-${f.key}`}>{f.label}{f.hint ? <span className="text-dim"> ({f.hint})</span> : null}</label>
            <input id={`${uid}-${f.key}`} className="input mono" inputMode={f.decimal ? "decimal" : "numeric"} autoComplete="off" value={v[f.key]} onChange={(e) => setV((x) => ({ ...x, [f.key]: e.target.value }))} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setV(EXAMPLE)}>Fill an example match</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setV({ rounds: "", kills: "", deaths: "", assists: "", k1: "", k2: "", k3: "", k4: "", k5: "", adr: "", kast: "", impact: "" })}>Clear</button>
      </div>

      <div className="mt-5" aria-live="polite">
        {!r ? <p className="text-sm text-dim">Enter at least rounds, kills and deaths. Add the 1K–5K round counts for Rating 1.0, and ADR plus KAST for the 2.0-style approximation.</p>
          : !r.ok ? <p className="text-sm text-danger" role="alert">{r.error}</p>
          : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-dim">Rating 1.0 (published formula)</p>
                {r.r1 ? (
                  <>
                    <p className="mono mt-1 text-3xl font-bold text-silver">{r.r1.rating.toFixed(2)}</p>
                    <ul className="mt-2 space-y-0.5 text-sm text-mute">
                      <li>Kill rating: <span className="mono">{round2(r.r1.killRating)}</span> (KPR {r.r1.kpr.toFixed(3)} ÷ 0.679)</li>
                      <li>Survival rating: <span className="mono">{round2(r.r1.survivalRating)}</span> (SPR {r.r1.spr.toFixed(3)} ÷ 0.317, weighted 0.7)</li>
                      <li>Multi-kill rating: <span className="mono">{round2(r.r1.multiKillRating)}</span> (RMK {r.r1.rmk.toFixed(3)} ÷ 1.277)</li>
                    </ul>
                  </>
                ) : <p className="mt-2 text-sm text-mute">{r.r1Missing}</p>}
              </div>
              <div className="rounded-xl border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-dim">2.0-style approximation (community regression)</p>
                {r.r2 ? (
                  <>
                    <p className="mono mt-1 text-3xl font-bold text-silver">≈ {r.r2.rating.toFixed(2)}</p>
                    <ul className="mt-2 space-y-0.5 text-sm text-mute">
                      <li>KPR <span className="mono">{r.r2.kpr.toFixed(3)}</span> · DPR <span className="mono">{r.r2.dpr.toFixed(3)}</span></li>
                      <li>Impact <span className="mono">{r.r2.impact.toFixed(2)}</span> {r.r2.impactEstimated ? "(estimated from KPR and assists per round)" : "(as entered)"}</li>
                    </ul>
                    <p className="mt-2 text-xs text-dim">An approximation of HLTV’s Rating 2.0, not the real formula. Expect differences, especially over short samples.</p>
                  </>
                ) : <p className="mt-2 text-sm text-mute">{r.r2Missing}</p>}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
