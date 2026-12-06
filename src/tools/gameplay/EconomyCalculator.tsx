"use client";
import { useMemo, useState } from "react";
import { NumberField } from "@/components/client-ui";
import { ECON, ECONOMY_SOURCES, ECONOMY_VERIFIED_ON, KILL_REWARDS } from "./economy.data";
import { ENDINGS, endingsFor, lossBonus, moneyAfter, simulateMatch, type Ending, type RoundInput, type Side } from "./economy.logic";
import { SectionTitle, SourceLink, Verified, useCompleteOnce, usd } from "./ui";

const SLUG = "cs2-economy-calculator";

export default function EconomyCalculator() {
  const [startSide, setStartSide] = useState<Side>("CT");
  const [rounds, setRounds] = useState<RoundInput[]>([]);
  const [ending, setEnding] = useState<Ending | "">("");
  const [tKilled, setTKilled] = useState(0);
  const [bank, setBank] = useState<number | "">("");
  const complete = useCompleteOnce(SLUG);

  const match = useMemo(() => simulateMatch(startSide, rounds), [startSide, rounds]);
  const options = match.nextSide ? endingsFor(match.nextSide) : [];
  const chosen = options.find((o) => o.ending === ending)?.ending ?? options[0]?.ending;
  const bankNum = bank === "" ? 0 : bank;
  const side = match.nextSide;

  function add() {
    if (!chosen || match.finished) return;
    setRounds((r) => [...r, { ending: chosen, tKilled }]);
    setEnding("");
    setTKilled(0);
    complete();
  }

  const winRange = side === "T" ? `${usd(ECON.winElimination)}–${usd(ECON.winBombExploded)}` : `${usd(ECON.winElimination)}–${usd(ECON.winBombDefused)} plus ${usd(ECON.ctTeamAwardPerKill)} per Terrorist eliminated`;

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="eco-start">Side you start on</label>
          <select id="eco-start" className="select" value={startSide} onChange={(e) => setStartSide(e.target.value as Side)}>
            <option value="CT">Counter-Terrorists</option>
            <option value="T">Terrorists</option>
          </select>
          <p className="hint">Sides swap after round 12. Money and loss bonus reset at the half.</p>
        </div>
        <NumberField id="eco-bank" label="Lowest money on your team right now (optional)" value={bank} onChange={setBank} min={0} max={ECON.maxMoney} step={50} suffix="$" hint="Used to show the poorest player’s guaranteed money next round." />
      </div>

      <div className="mt-6 rounded-xl border border-line bg-ink-2 p-4" aria-live="polite">
        {match.finished ? (
          <p className="font-semibold text-silver">
            Regulation is over: {match.scoreUs}–{match.scoreThem} ({match.result === "win" ? "win" : match.result === "loss" ? "loss" : "draw after 24 rounds"}). Overtime uses separate money rules and is not modelled here.
          </p>
        ) : (
          <>
            <p className="eyebrow">Next: round {match.nextRound} · you are {side === "T" ? "Terrorists" : "Counter-Terrorists"} · score {match.scoreUs}–{match.scoreThem}</p>
            {match.nextIsHalfStart && <p className="mt-2 text-sm text-mute">Start of a half: every player has {usd(ECON.startMoney)} and both teams begin one step up the loss ladder.</p>}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-sm text-mute">If you lose this round, each player gets at least</p>
                <p className="mono text-2xl font-semibold text-silver">{usd(match.nextIfLoss)}</p>
                <p className="hint">{usd(ECON.loserBonusBase)} + {match.usLossLevel} × {usd(ECON.loserBonusStep)} (loss level {match.usLossLevel} of {ECON.maxLossLevel}){side === "T" ? `; +${usd(ECON.plantedButDefused)} if the bomb was planted` : ""}</p>
                {bank !== "" && !match.nextIsHalfStart && <p className="mt-1 text-sm text-mute">Poorest player next round: <span className="mono font-semibold text-silver">{usd(moneyAfter(bankNum, match.nextIfLoss))}</span> ({usd(bankNum)} + {usd(match.nextIfLoss)})</p>}
              </div>
              <div>
                <p className="text-sm text-mute">If you win, each player gets</p>
                <p className="mono text-lg font-semibold text-silver break-words">{winRange}</p>
                <p className="hint">Opponents’ next loss would pay them {usd(lossBonus(match.themLossLevel))}.</p>
              </div>
            </div>
          </>
        )}
      </div>

      {!match.finished && (
        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end">
          <div className="min-w-0">
            <label className="label" htmlFor="eco-ending">How round {match.nextRound} ended</label>
            <select id="eco-ending" className="select" value={chosen} onChange={(e) => setEnding(e.target.value as Ending)}>
              {options.map((o) => <option key={o.ending} value={o.ending}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="eco-kills">Terrorists eliminated</label>
            <select id="eco-kills" className="select" value={tKilled} onChange={(e) => setTKilled(Number(e.target.value))}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={add}>Add round</button>
        </div>
      )}
      <p className="hint">“Terrorists eliminated” only changes the CT income: {usd(ECON.ctTeamAwardPerKill)} to every CT per Terrorist killed, win or lose.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRounds((r) => r.slice(0, -1))} disabled={rounds.length === 0}>Undo last round</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRounds([])} disabled={rounds.length === 0}>Reset match</button>
      </div>

      <SectionTitle>Round log</SectionTitle>
      {match.rows.length === 0 ? (
        <p className="text-sm text-dim">No rounds yet. Add the pistol round to start the log.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Team income per player for each round played</caption>
            <thead>
              <tr><th scope="col">#</th><th scope="col">Side</th><th scope="col">Result</th><th scope="col">Your team, per player</th><th scope="col">Opponents, per player</th><th scope="col">Your next loss pays</th></tr>
            </thead>
            <tbody>
              {match.rows.map((r) => (
                <tr key={r.round}>
                  <td className="mono">{r.round}</td>
                  <td>{r.usSide}</td>
                  <td><span className={`badge ${r.usWon ? "badge-ok" : "badge-danger"}`}>{r.usWon ? "Won" : "Lost"}</span> <span className="text-mute">{ENDINGS[r.ending].label.split(": ")[1]}</span> <span className="mono text-dim">{r.scoreUs}–{r.scoreThem}</span></td>
                  <td><span className="mono font-semibold text-silver">{usd(r.us.amount)}</span><br /><span className="text-xs text-dim">{r.us.maths}</span></td>
                  <td><span className="mono">{usd(r.them.amount)}</span><br /><span className="text-xs text-dim">{r.them.maths}</span></td>
                  <td className="mono">{r.round === ECON.roundsPerHalf ? "resets" : usd(lossBonus(r.usLossLevelAfter))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SectionTitle>Kill rewards (Competitive)</SectionTitle>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Money awarded to the player for a kill, by weapon</caption>
          <thead><tr><th scope="col">Class</th><th scope="col">Weapons</th><th scope="col">Reward</th></tr></thead>
          <tbody>
            {KILL_REWARDS.map((k) => (
              <tr key={k.weapons}><td>{k.group}</td><td>{k.weapons}{k.note && <span className="block text-xs text-dim">{k.note}</span>}</td><td className="mono font-semibold text-silver">{usd(k.reward)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Also personal: {usd(ECON.playerPlant)} for planting the bomb and {usd(ECON.playerDefuse)} for defusing it. Money is capped at {usd(ECON.maxMoney)}. Kill rewards are on top of the guaranteed team income shown above.</p>

      <Verified date={ECONOMY_VERIFIED_ON}>
        Values read from <SourceLink {...ECONOMY_SOURCES.cfg} />, <SourceLink {...ECONOMY_SOURCES.vdata} /> and the <SourceLink {...ECONOMY_SOURCES.notes} />. The rule that Terrorists who survive a time-expiry loss receive nothing is not in the public config; it is long-standing behaviour documented by the community. Valve can change any of these in a patch.
      </Verified>
    </div>
  );
}
