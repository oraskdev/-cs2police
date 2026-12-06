"use client";
import { useMemo, useState } from "react";
import { ECON } from "./economy.data";
import { lossBonus } from "./economy.logic";
import { EMPTY_LOADOUT, grenadeCount, planTeam, priceLoadout, referenceLoadouts, type Loadout, type Tier } from "./buy.logic";
import { GRENADE_LIMIT_TOTAL, PRICES_SOURCE, PRICES_VERIFIED_ON, getItem, itemsFor, priceOf, type BuySide, type ItemKind } from "./prices";
import { SectionTitle, SourceLink, Verified, useCompleteOnce, usd } from "./ui";

const SLUG = "cs2-buy-round-planner";
type Player = { money: number | ""; loadout: Loadout };
const START: Player[] = Array.from({ length: 5 }, () => ({ money: "", loadout: EMPTY_LOADOUT }));
const PRIMARY_GROUPS: { kind: ItemKind; label: string }[] = [
  { kind: "rifle", label: "Rifles" }, { kind: "sniper", label: "Sniper rifles" }, { kind: "smg", label: "SMGs" }, { kind: "shotgun", label: "Shotguns" }, { kind: "mg", label: "Machine guns" },
];
const TIER_LABEL: Record<Tier, string> = { full: "Full buy", force: "Force buy", eco: "Eco" };
const TIER_BADGE: Record<Tier, string> = { full: "badge-ok", force: "badge-warn", eco: "badge-blue" };

/** Drops items the other side cannot buy when the side changes. */
function fitToSide(side: BuySide, l: Loadout): Loadout {
  const ok = (id: string) => (id && getItem(id)?.sides.includes(side) ? id : "");
  return { ...l, primary: ok(l.primary), pistol: ok(l.pistol), kit: side === "CT" ? l.kit : false };
}

export default function BuyRoundPlanner() {
  const [side, setSide] = useState<BuySide>("T");
  const [lossLevel, setLossLevel] = useState(1);
  const [plant, setPlant] = useState(false);
  const [players, setPlayers] = useState<Player[]>(START);
  const complete = useCompleteOnce(SLUG);

  const plan = useMemo(() => planTeam(side, players, { lossLevel, plantBonus: plant }), [side, players, lossLevel, plant]);
  const ref = referenceLoadouts(side);
  const fireName = side === "T" ? "Molotov" : "Incendiary";
  const firePrice = priceOf(side === "T" ? "weapon_molotov" : "weapon_incgrenade");

  function update(i: number, patch: Partial<Player> | { loadout: Partial<Loadout> }) {
    setPlayers((ps) => ps.map((p, n) => {
      if (n !== i) return p;
      if ("loadout" in patch && patch.loadout) return { ...p, loadout: { ...p.loadout, ...patch.loadout } };
      return { ...p, ...(patch as Partial<Player>) };
    }));
    complete();
  }
  function changeSide(s: BuySide) {
    setSide(s);
    setPlayers((ps) => ps.map((p) => ({ ...p, loadout: fitToSide(s, p.loadout) })));
  }
  const anyMoney = players.some((p) => p.money !== "");

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="buy-side">Your side</label>
          <select id="buy-side" className="select" value={side} onChange={(e) => changeSide(e.target.value as BuySide)}>
            <option value="T">Terrorists</option>
            <option value="CT">Counter-Terrorists</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="buy-loss">If you lose this round, the loss bonus is</label>
          <select id="buy-loss" className="select" value={lossLevel} onChange={(e) => setLossLevel(Number(e.target.value))}>
            {[0, 1, 2, 3, 4].map((l) => <option key={l} value={l}>{usd(lossBonus(l))}{l === 1 ? " (first round of a half)" : l === 4 ? " (maximum)" : ""}</option>)}
          </select>
          <p className="hint">Shown in-game on the scoreboard as your team’s loss bonus.</p>
        </div>
      </div>
      {side === "T" && (
        <label className="mt-3 flex min-h-11 items-center gap-3 text-sm text-mute" htmlFor="buy-plant">
          <input id="buy-plant" type="checkbox" className="h-5 w-5" checked={plant} onChange={(e) => setPlant(e.target.checked)} />
          Assume we plant the bomb before losing (+{usd(ECON.plantedButDefused)} each)
        </label>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPlayers((ps) => ps.map((p) => ({ ...p, loadout: ref.full }))); complete(); }}>Set everyone to the reference full buy</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlayers((ps) => ps.map((p) => ({ ...p, loadout: EMPTY_LOADOUT })))}>Clear loadouts</button>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {players.map((p, i) => {
          const r = plan.players[i];
          const check = priceLoadout(side, p.loadout);
          const id = `buy-p${i}`;
          const full = grenadeCount(p.loadout) >= GRENADE_LIMIT_TOTAL;
          const nade = (key: "smoke" | "he" | "fire" | "decoy", label: string, price: number) => (
            <label key={key} className="flex min-h-11 items-center gap-2 text-sm text-mute" htmlFor={`${id}-${key}`}>
              <input id={`${id}-${key}`} type="checkbox" className="h-5 w-5 shrink-0" checked={p.loadout[key]} disabled={!p.loadout[key] && full} onChange={(e) => update(i, { loadout: { [key]: e.target.checked } })} />
              <span>{label} <span className="mono text-dim">{usd(price)}</span></span>
            </label>
          );
          return (
            <fieldset key={i} className="min-w-0 rounded-xl border border-line bg-ink-2 p-4">
              <legend className="px-1 text-sm font-semibold text-silver">Player {i + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor={`${id}-money`}>Money</label>
                  <input id={`${id}-money`} className="input mono" type="number" inputMode="numeric" min={0} max={ECON.maxMoney} step={50} placeholder="0" value={p.money} onChange={(e) => update(i, { money: e.target.value === "" ? "" : Number(e.target.value) })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${id}-primary`}>Primary weapon</label>
                  <select id={`${id}-primary`} className="select" value={p.loadout.primary} onChange={(e) => update(i, { loadout: { primary: e.target.value } })}>
                    <option value="">None</option>
                    {PRIMARY_GROUPS.map((g) => (
                      <optgroup key={g.kind} label={g.label}>
                        {itemsFor(side, [g.kind]).map((it) => <option key={it.id} value={it.id}>{it.name} — {usd(it.price)}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${id}-pistol`}>Pistol</label>
                  <select id={`${id}-pistol`} className="select" value={p.loadout.pistol} onChange={(e) => update(i, { loadout: { pistol: e.target.value } })}>
                    <option value="">Keep default pistol — $0</option>
                    {itemsFor(side, ["pistol"]).map((it) => <option key={it.id} value={it.id}>{it.name} — {usd(it.price)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${id}-armor`}>Armour</label>
                  <select id={`${id}-armor`} className="select" value={p.loadout.armor} onChange={(e) => update(i, { loadout: { armor: e.target.value as Loadout["armor"] } })}>
                    <option value="">None</option>
                    <option value="item_kevlar">Kevlar Vest — {usd(priceOf("item_kevlar"))}</option>
                    <option value="item_assaultsuit">Kevlar + Helmet — {usd(priceOf("item_assaultsuit"))}</option>
                  </select>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3">
                {nade("smoke", "Smoke", priceOf("weapon_smokegrenade"))}
                {nade("fire", fireName, firePrice)}
                {nade("he", "HE", priceOf("weapon_hegrenade"))}
                {nade("decoy", "Decoy", priceOf("weapon_decoy"))}
                <div className="flex min-h-11 items-center gap-2 text-sm text-mute">
                  <label htmlFor={`${id}-flash`}>Flashbangs</label>
                  <select id={`${id}-flash`} className="select !w-auto" value={p.loadout.flashes} onChange={(e) => update(i, { loadout: { flashes: Number(e.target.value) as 0 | 1 | 2 } })}>
                    {[0, 1, 2].map((n) => <option key={n} value={n} disabled={n > p.loadout.flashes && grenadeCount(p.loadout) - p.loadout.flashes + n > GRENADE_LIMIT_TOTAL}>{n}</option>)}
                  </select>
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm text-mute" htmlFor={`${id}-zeus`}>
                  <input id={`${id}-zeus`} type="checkbox" className="h-5 w-5 shrink-0" checked={p.loadout.zeus} onChange={(e) => update(i, { loadout: { zeus: e.target.checked } })} />
                  <span>Zeus <span className="mono text-dim">{usd(priceOf("weapon_taser"))}</span></span>
                </label>
                {side === "CT" && (
                  <label className="flex min-h-11 items-center gap-2 text-sm text-mute" htmlFor={`${id}-kit`}>
                    <input id={`${id}-kit`} type="checkbox" className="h-5 w-5 shrink-0" checked={p.loadout.kit} onChange={(e) => update(i, { loadout: { kit: e.target.checked } })} />
                    <span>Defuse kit <span className="mono text-dim">{usd(priceOf("item_defuser"))}</span></span>
                  </label>
                )}
              </div>
              <div className="mt-3 border-t border-line pt-3 text-sm" aria-live="polite">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-mute">Cost <span className="mono font-semibold text-silver">{usd(r.cost)}</span></span>
                  {r.affordable
                    ? <span className="text-mute">Left <span className="mono font-semibold text-silver">{usd(r.remaining)}</span></span>
                    : <span className="text-danger" role="alert">Cannot afford: short by <span className="mono font-semibold">{usd(r.shortBy)}</span></span>}
                </p>
                {check.errors.map((e) => <p key={e} className="mt-1 text-danger" role="alert">{e}</p>)}
                <p className="mt-1 text-mute">
                  Next round if lost: <span className="mono font-semibold text-silver">{usd(r.nextIfLoss)}</span>{" "}
                  <span className={`badge ${TIER_BADGE[r.nextTierIfLoss]}`}>{TIER_LABEL[r.nextTierIfLoss]} possible</span>
                </p>
                {!r.affordable && <p className="hint">The “next round” figure assumes this player buys nothing.</p>}
              </div>
            </fieldset>
          );
        })}
      </div>

      <SectionTitle>Team summary</SectionTitle>
      <div className="rounded-xl border border-line bg-ink-2 p-4" aria-live="polite">
        {!anyMoney ? (
          <p className="text-sm text-dim">Enter each player’s money to see what the team can afford.</p>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-2 text-silver">
              <span className={`badge ${TIER_BADGE[plan.verdict]}`}>{plan.verdict === "full" ? "Team full buy affordable" : plan.verdict === "force" ? "Force buy affordable" : "Eco round"}</span>
              <span className="text-sm text-mute">{plan.canFullBuyNow} of 5 players can afford the reference full buy ({usd(plan.fullBuyCost)}).</span>
            </p>
            <p className="mt-2 text-sm text-mute">Team money <span className="mono font-semibold text-silver">{usd(plan.totalMoney)}</span> · planned spend <span className="mono font-semibold text-silver">{usd(plan.totalCost)}</span>{!plan.allAffordable && <span className="text-danger"> · at least one loadout is not affordable or not allowed</span>}</p>
            <p className="mt-2 text-sm text-mute">After this plan and a lost round (+{usd(plan.lossAward)} each), <span className="font-semibold text-silver">{plan.canFullBuyAfterLoss} of 5</span> players could full buy next round.</p>
          </>
        )}
      </div>
      <p className="hint">
        Reference loadouts used for the labels (a planning convention, not a game rule). Full buy: {side === "T" ? "AK-47" : "M4A1-S"}, Kevlar + Helmet, smoke, one flashbang, {fireName.toLowerCase()}{side === "CT" ? ", defuse kit" : ""} = {usd(plan.fullBuyCost)}. Force buy: {side === "T" ? "MAC-10" : "MP9"} + Kevlar Vest = {usd(plan.forceBuyCost)}. Kill rewards and the CT {usd(ECON.ctTeamAwardPerKill)}-per-kill award are not included, so real money is often higher.
      </p>
      <Verified date={PRICES_VERIFIED_ON}>Prices read from <SourceLink {...PRICES_SOURCE} />. Valve changes prices in balance patches; check the in-game buy menu if a number looks out of date.</Verified>
    </div>
  );
}
