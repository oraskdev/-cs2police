"use client";
import { DEFAULT_PRACTICE, needsCheats, practiceCfg, validKey, type PracticeState } from "./practice.logic";
import { Choice, Note, Out, Section, Slider, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-practice-config-generator";
const Cheat = <span className="badge badge-warn">sv_cheats</span>;

function KeyField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const bad = value.trim() !== "" && !validKey(value);
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="input mono" value={value} onChange={(e) => onChange(e.target.value)} placeholder="e.g. MOUSE5 or n" maxLength={16} autoComplete="off" spellCheck={false} aria-invalid={bad} aria-describedby={`${id}-h`} />
      <p id={`${id}-h`} className={`hint ${bad ? "!text-danger" : ""}`} role={bad ? "alert" : undefined}>{bad ? "Use a single key name such as n, F6 or MOUSE5." : "Leave empty to skip this bind."}</p>
    </div>
  );
}

export default function PracticeConfig() {
  /** Serialisable state: `PracticeState`. */
  const [s, setState, reset] = usePersistedState<PracticeState>("practice", DEFAULT_PRACTICE);
  const set = (patch: Partial<PracticeState>) => setState((p) => ({ ...p, ...patch }));
  const cfg = practiceCfg(s);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-6">
        <Note tone="warn">For private and offline practice servers only. These commands need control of the server, so they do nothing in matchmaking, Premier or on any server you do not run.</Note>
        <Section title="Round rules" aside={<button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle id="pr-warmup" label="End warmup immediately" checked={s.endWarmup} onChange={(v) => set({ endWarmup: v })} hint="mp_warmup_end" />
            <Toggle id="pr-long" label="60-minute rounds" checked={s.longRounds} onChange={(v) => set({ longRounds: v })} hint="mp_roundtime, _defuse and _hostage at their maximum of 60." />
            <Toggle id="pr-freeze" label="No freeze time" checked={s.noFreezeTime} onChange={(v) => set({ noFreezeTime: v })} hint="mp_freezetime 0" />
            <Toggle id="pr-win" label="Rounds never end" checked={s.ignoreWinConditions} onChange={(v) => set({ ignoreWinConditions: v })} hint="mp_ignore_round_win_conditions 1" />
            <Toggle id="pr-respawn" label="Respawn after dying" checked={s.respawn} onChange={(v) => set({ respawn: v })} hint="mp_respawn_on_death_ct / _t" />
            <Toggle id="pr-fall" label="No fall damage" checked={s.noFallDamage} onChange={(v) => set({ noFallDamage: v })} hint="sv_falldamage_scale 0" />
          </div>
        </Section>
        <Section title="Money, weapons and grenades">
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle id="pr-money" label="Maximum money" checked={s.maxMoney} onChange={(v) => set({ maxMoney: v })} hint="mp_maxmoney and mp_startmoney 65535" />
            <Toggle id="pr-buy" label="Buy anywhere, any time" checked={s.buyAnywhere} onChange={(v) => set({ buyAnywhere: v })} hint="mp_buy_anywhere 1, mp_buytime 9999" />
            <Toggle id="pr-armor" label="Free kevlar and helmet" checked={s.freeArmor} onChange={(v) => set({ freeArmor: v })} hint="mp_free_armor 2" />
            <Toggle id="pr-nades" label="Carry five grenades (two flashbangs)" checked={s.moreGrenades} onChange={(v) => set({ moreGrenades: v })} hint="ammo_grenade_limit_total 5, ammo_grenade_limit_flashbang 2" />
            <Toggle id="pr-preview" label="Grenade trajectory and landing preview" checked={s.grenadePreview} onChange={(v) => set({ grenadePreview: v })} hint="sv_grenade_trajectory_prac_pipreview 1 plus a visible trail" />
            <Toggle id="pr-impacts" label="Show bullet impacts" checked={s.showImpacts} onChange={(v) => set({ showImpacts: v })} hint="sv_showimpacts 1 (client in red, server in blue), kept for 10 s" />
            <Toggle id="pr-pos" label="Show position and angles" checked={s.showPosition} onChange={(v) => set({ showPosition: v })} hint="cl_showpos 1" badge={Cheat} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Choice id="pr-ammo" label="Infinite ammo (sv_infinite_ammo)" value={s.infiniteAmmo} onChange={(v) => set({ infiniteAmmo: v as 0 | 1 | 2 })} options={[{ value: 0, label: "Off" }, { value: 1, label: "1 · never reload" }, { value: 2, label: "2 · unlimited reserve, still reload" }]} hint="Cheat-protected, so sv_cheats 1 is added automatically." />
            {s.grenadePreview && <Slider id="pr-trail" label="Trajectory trail time" unit="s" value={s.trailSeconds} min={0} max={8} step={1} onChange={(v) => set({ trailSeconds: v })} hint="sv_grenade_trajectory_prac_trailtime, 0 to 8 seconds." />}
          </div>
        </Section>
        <Section title="Bots">
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice id="pr-bots" label="Bots at start" value={s.bots} onChange={(v) => set({ bots: v })} options={[{ value: "kick", label: "Kick all bots" }, { value: "one-each", label: "One bot on each team" }, { value: "keep", label: "Leave bots as they are" }]} />
            <div className="grid gap-3">
              <Toggle id="pr-stop" label="Bots stand still" checked={s.botsFrozen} onChange={(v) => set({ botsFrozen: v })} hint="bot_stop 1" badge={Cheat} />
              <Toggle id="pr-noshoot" label="Bots do not shoot" checked={s.botsDontShoot} onChange={(v) => set({ botsDontShoot: v })} hint="bot_dont_shoot 1" badge={Cheat} />
              <Toggle id="pr-crouch" label="Bots crouch" checked={s.botsCrouch} onChange={(v) => set({ botsCrouch: v })} hint="bot_crouch 1" badge={Cheat} />
            </div>
          </div>
        </Section>
        <Section title="Practice binds">
          <div className="grid gap-4 sm:grid-cols-3">
            <KeyField id="pr-noclip" label="Noclip key" value={s.noclipKey} onChange={(v) => set({ noclipKey: v })} />
            <KeyField id="pr-rethrow" label="Rethrow last grenade key" value={s.rethrowKey} onChange={(v) => set({ rethrowKey: v })} />
            <KeyField id="pr-botplace" label="Place bot key" value={s.botPlaceKey} onChange={(v) => set({ botPlaceKey: v })} />
          </div>
        </Section>
      </div>
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${needsCheats(s) ? "badge-warn" : "badge-ok"}`}>{needsCheats(s) ? "Uses sv_cheats 1" : "No cheat-protected commands"}</span>
          <span className="badge">Private servers only</span>
        </div>
        <Out slug={SLUG} label="practice.cfg" value={cfg} rows={14} filename="practice.cfg" />
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-mute">
          <li>Save the file as <span className="mono break-all text-silver">…/Counter-Strike Global Offensive/game/csgo/cfg/practice.cfg</span>.</li>
          <li>Start a private match: Play &gt; Practice, or type <span className="mono text-silver">map de_dust2</span> in the console.</li>
          <li>Open the console and type <span className="mono text-silver">exec practice</span>.</li>
        </ol>
        <Note>CS2 also has built-in practice options under Play &gt; Practice (infinite ammo, grenade camera, infinite warmup). This file is for when you want the same setup every time or more control than those toggles give.</Note>
      </div>
    </div>
  );
}
