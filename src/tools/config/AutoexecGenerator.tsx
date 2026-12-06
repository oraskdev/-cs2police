"use client";
import { useMemo, type ReactNode } from "react";
import { AUTOEXEC_PATHS, DEFAULT_AUTOEXEC, HUD_COLORS, autoexecCfg, filterCrosshairPaste, type AutoexecState } from "./autoexec.logic";
import { VIEWMODEL_SPECS } from "./viewmodel.logic";
import { BindEditor } from "./KeybindGenerator";
import { NumberField } from "@/components/client-ui";
import { Choice, Note, Out, Slider, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-autoexec-generator";
const SHOW = [{ value: 0, label: "Never" }, { value: 1, label: "Only when poor" }, { value: 2, label: "Always" }];

function Block({ id, title, on, onToggle, children }: { id: string; title: string; on: boolean; onToggle: (v: boolean) => void; children: ReactNode }) {
  return (
    <section className={`min-w-0 rounded-xl border p-4 transition-colors ${on ? "border-line-2 bg-ink-2/50" : "border-line bg-ink-2/20"}`} aria-labelledby={`${id}-t`}>
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-t`} className="text-base font-semibold text-silver">{title}</h3>
        <label htmlFor={`${id}-on`} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-mute">
          <input id={`${id}-on`} type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />Include
        </label>
      </div>
      {on && <div className="mt-3">{children}</div>}
    </section>
  );
}

export default function AutoexecGenerator() {
  /** Serialisable state: `AutoexecState`. */
  const [s, setState, reset] = usePersistedState<AutoexecState>("autoexec", DEFAULT_AUTOEXEC);
  const up = <K extends keyof AutoexecState>(k: K, patch: Partial<AutoexecState[K]>) => setState((p) => ({ ...p, [k]: { ...(p[k] as object), ...patch } }));
  const num = (v: number | "", d: number) => (v === "" ? d : v);
  const cfg = useMemo(() => autoexecCfg(s), [s]);
  const paste = useMemo(() => filterCrosshairPaste(s.crosshair.pasted), [s.crosshair.pasted]);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-mute">Switch on the sections you want. Anything left off is not written, so CS2 keeps its current value.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>
        </div>

        <Block id="ax-mouse" title="Mouse" on={s.mouse.on} onToggle={(v) => up("mouse", { on: v })}>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField id="ax-sens" label="Sensitivity" value={s.mouse.sensitivity} min={0.0001} max={8} step={0.01} onChange={(v) => up("mouse", { sensitivity: num(v, 1.25) })} hint="sensitivity · up to 8" />
            <NumberField id="ax-zoom" label="Zoom sensitivity ratio" value={s.mouse.zoomRatio} min={0.01} max={3} step={0.01} onChange={(v) => up("mouse", { zoomRatio: num(v, 1) })} hint="zoom_sensitivity_ratio · 0.01–3" />
            <NumberField id="ax-yaw" label="m_yaw" value={s.mouse.mYaw} min={0.001} max={1} step={0.0001} onChange={(v) => up("mouse", { mYaw: num(v, 0.022) })} hint="Default 0.022. Leave unless you know why." />
          </div>
        </Block>

        <Block id="ax-xh" title="Crosshair" on={s.crosshair.on} onToggle={(v) => up("crosshair", { on: v })}>
          <label className="label" htmlFor="ax-xh-paste">Paste crosshair commands</label>
          <textarea id="ax-xh-paste" className="textarea mono text-sm" rows={5} value={s.crosshair.pasted} onChange={(e) => up("crosshair", { pasted: e.target.value.slice(0, 6000) })} placeholder={"cl_crosshairstyle 4\ncl_crosshair_length 8\ncl_crosshair_thickness 1\ncl_crosshair_gap 4"} spellCheck={false} aria-describedby="ax-xh-h" />
          <p id="ax-xh-h" className="hint" aria-live="polite">
            {paste.lines.length} crosshair command(s) will be written.
            {paste.ignored > 0 && ` ${paste.ignored} non-crosshair line(s) ignored.`}
            {" "}Build the commands with the <a className="text-blue-2 underline" href="/cs2-crosshair-generator">crosshair generator</a>.
          </p>
          {paste.removed.length > 0 && <p className="mt-2 text-sm text-warn" role="alert">Left out because CS2 no longer uses them: <span className="mono break-all">{paste.removed.join(", ")}</span>. These are CS:GO-era crosshair cvars replaced by the pixel-based system.</p>}
        </Block>

        <Block id="ax-vm" title="Viewmodel" on={s.viewmodel.on} onToggle={(v) => up("viewmodel", { on: v })}>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["fov", "x", "y", "z"] as const).map((k) => { const sp = VIEWMODEL_SPECS[k]; return <Slider key={k} id={`ax-vm-${k}`} label={sp.name} value={s.viewmodel[k]} min={sp.min} max={sp.max} step={sp.step} onChange={(v) => up("viewmodel", { [k]: v })} />; })}
            <Toggle id="ax-vm-left" label="Left-handed" checked={s.viewmodel.leftHanded} onChange={(v) => up("viewmodel", { leftHanded: v })} />
          </div>
        </Block>

        <Block id="ax-hud" title="HUD and radar" on={s.hud.on} onToggle={(v) => up("hud", { on: v })}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice id="ax-hudcolor" label="HUD colour (cl_hud_color)" value={s.hud.hudColor} onChange={(v) => up("hud", { hudColor: v })} options={HUD_COLORS.map((n, i) => ({ value: i, label: `${i} · ${n}` }))} />
            <Choice id="ax-teamid" label="Teammate overhead ID (cl_teamid_overhead_mode)" value={s.hud.teamIdMode} onChange={(v) => up("hud", { teamIdMode: v })} options={[{ value: 0, label: "0 · Off" }, { value: 1, label: "1 · Pips" }, { value: 2, label: "2 · Pips and name" }, { value: 3, label: "3 · Pips, name and equipment" }]} />
            <Slider id="ax-hudscale" label="hud_scaling" value={s.hud.hudScaling} min={0.9} max={1.1} step={0.01} onChange={(v) => up("hud", { hudScaling: v })} />
            <Slider id="ax-radarscale" label="cl_radar_scale" value={s.hud.radarScale} min={0.25} max={1} step={0.05} onChange={(v) => up("hud", { radarScale: v })} />
            <Slider id="ax-radarhud" label="cl_hud_radar_scale" value={s.hud.radarHudScale} min={0.8} max={1.3} step={0.05} onChange={(v) => up("hud", { radarHudScale: v })} />
            <div className="grid gap-3">
              <Toggle id="ax-centered" label="Radar always centred" checked={s.hud.radarCentered} onChange={(v) => up("hud", { radarCentered: v })} />
              <Toggle id="ax-rotate" label="Radar rotates" checked={s.hud.radarRotate} onChange={(v) => up("hud", { radarRotate: v })} />
              <Toggle id="ax-loadout" label="Show loadout on HUD" checked={s.hud.showLoadout} onChange={(v) => up("hud", { showLoadout: v })} />
            </div>
          </div>
        </Block>

        <Block id="ax-audio" title="Audio" on={s.audio.on} onToggle={(v) => up("audio", { on: v })}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Slider id="ax-vol" label="volume" value={s.audio.volume} min={0} max={1} step={0.01} onChange={(v) => up("audio", { volume: v })} />
            <Choice id="ax-eq" label="EQ profile (snd_headphone_eq)" value={s.audio.eq} onChange={(v) => up("audio", { eq: v })} options={[{ value: 0, label: "Natural" }, { value: 1, label: "Crisp" }, { value: 2, label: "Smooth" }]} />
            <Slider id="ax-iso" label="L/R isolation (snd_spatialize_lerp)" value={s.audio.isolation} min={0} max={1} step={0.01} onChange={(v) => up("audio", { isolation: v })} />
            <Slider id="ax-voip" label="snd_voipvolume" value={s.audio.voipVolume} min={0} max={2} step={0.05} onChange={(v) => up("audio", { voipVolume: v })} />
            <Slider id="ax-ten" label="snd_tensecondwarning_volume" value={s.audio.tenSecond} min={0} max={1} step={0.01} onChange={(v) => up("audio", { tenSecond: v })} />
            <div className="grid gap-3">
              <Toggle id="ax-persp" label="Perspective correction" checked={s.audio.perspective} onChange={(v) => up("audio", { perspective: v })} />
              <Toggle id="ax-focus" label="Mute when window loses focus" checked={s.audio.muteLoseFocus} onChange={(v) => up("audio", { muteLoseFocus: v })} />
            </div>
          </div>
        </Block>

        <Block id="ax-net" title="Network, frame rate and telemetry" on={s.network.on} onToggle={(v) => up("network", { on: v })}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice id="ax-buffer" label="Buffering to smooth over packet loss (cl_net_buffer_ticks)" value={s.network.bufferTicks} onChange={(v) => up("network", { bufferTicks: v })} options={[{ value: 0, label: "0 · None" }, { value: 1, label: "1 packet" }, { value: 2, label: "2 packets" }]} hint="Adds delay in exchange for smoothness on unstable connections. This replaces cl_interp tweaks." />
            <NumberField id="ax-ping" label="Max matchmaking ping" value={s.network.maxPing} min={25} max={350} step={5} onChange={(v) => up("network", { maxPing: num(v, 150) })} hint="mm_dedicated_search_maxping · 25–350" suffix="ms" />
            <NumberField id="ax-fps" label="fps_max (0 = unlimited)" value={s.network.fpsMax} min={0} max={1000} step={1} onChange={(v) => up("network", { fpsMax: num(v, 0) })} hint="Applied at startup; it cannot be changed while connected." />
            <NumberField id="ax-fpsui" label="fps_max_ui (menus)" value={s.network.fpsMaxUi} min={0} max={1000} step={1} onChange={(v) => up("network", { fpsMaxUi: num(v, 120) })} />
            <Choice id="ax-tfps" label="Show frame time / FPS" value={s.network.telemetryFps} onChange={(v) => up("network", { telemetryFps: v })} options={SHOW} hint="cl_hud_telemetry_frametime_show" />
            <Choice id="ax-tping" label="Show ping" value={s.network.telemetryPing} onChange={(v) => up("network", { telemetryPing: v })} options={SHOW} hint="cl_hud_telemetry_ping_show" />
            <Choice id="ax-tloss" label="Show packet misdelivery" value={s.network.telemetryLoss} onChange={(v) => up("network", { telemetryLoss: v })} options={SHOW} hint="cl_hud_telemetry_net_misdelivery_show" />
          </div>
        </Block>

        <Block id="ax-binds" title="Binds" on={s.binds.on} onToggle={(v) => up("binds", { on: v })}>
          <BindEditor map={s.binds.map} onChange={(map) => up("binds", { map })} idPrefix="ax-kb" />
          <p className="hint">Only the keys you assign here are written. For buy binds use the buy binds generator and paste its lines into the file.</p>
        </Block>

        <Toggle id="ax-write" label="End with host_writeconfig" checked={s.writeConfig} onChange={(v) => setState((p) => ({ ...p, writeConfig: v }))} hint="Saves the applied values to your CS2 config so they persist even if the autoexec is not run next time." />
      </div>

      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div aria-live="polite"><Out slug={SLUG} label="autoexec.cfg" value={cfg} rows={14} filename="autoexec.cfg" /></div>
        <div className="rounded-xl border border-line-2 bg-ink-2/60 p-4">
          <p className="eyebrow">Where the file goes</p>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-mute">
            <li>In Steam, right-click Counter-Strike 2 &gt; Manage &gt; Browse local files, then open <span className="mono text-silver">game/csgo/cfg</span>.</li>
            <li>Put <span className="mono text-silver">autoexec.cfg</span> there. Typical Windows path:<span className="mono mt-1 block break-all text-xs text-silver">{AUTOEXEC_PATHS.windows}</span></li>
            <li>Make sure Windows has not saved it as <span className="mono text-silver">autoexec.cfg.txt</span>.</li>
            <li>Add <span className="mono text-silver">+exec autoexec</span> to the game&apos;s launch options (Properties &gt; General) so it runs on every start.</li>
            <li>To test, open the console and type <span className="mono text-silver">exec autoexec</span>. You should see &quot;autoexec.cfg loaded&quot;.</li>
          </ol>
        </div>
        <Note>The older <span className="mono">…/userdata/&lt;id&gt;/730/local/cfg</span> folder holds CS2&apos;s own saved settings. Hand-written configs belong in <span className="mono">game/csgo/cfg</span>.</Note>
      </div>
    </div>
  );
}
