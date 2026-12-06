"use client";
import { useState } from "react";
import { AUDIO_SETTINGS, DEFAULT_AUDIO, audioCommands, normalizeAudioValue, type AudioGroup, type AudioState } from "./audio.logic";
import { Choice, Note, Out, Section, Slider, Toggle, usePersistedState } from "./ui";

const SLUG = "cs2-audio-settings";
const GROUPS: { id: AudioGroup; title: string; blurb: string }[] = [
  { id: "Mix", title: "Mix and spatial audio", blurb: "How the game positions and shapes sound in your headphones." },
  { id: "Music", title: "Music volumes", blurb: "Each cue has its own volume. The in-game sliders show percentages; the cvars store a 0 to 1 value that is not the same number, so if you need an exact match set it in game and read the cvar back in the console." },
  { id: "Voice", title: "Voice chat", blurb: "Who you hear and how loud." },
];

export default function AudioSettings() {
  /** Serialisable state: record of setting id to number | boolean. */
  const [state, setState, reset] = usePersistedState<AudioState>("audio", DEFAULT_AUDIO);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const set = (id: string, v: number | boolean) => setState((p) => ({ ...p, [id]: v }));
  const lines = audioCommands(state, onlyChanged);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0 space-y-6">
        {GROUPS.map((g) => (
          <Section key={g.id} title={g.title} aside={g.id === "Mix" ? <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset to defaults</button> : undefined}>
            <p className="mb-3 text-sm text-mute">{g.blurb}</p>
            <div className="grid gap-4">
              {AUDIO_SETTINGS.filter((s) => s.group === g.id).map((s) => {
                const v = normalizeAudioValue(s, state[s.id]);
                const hint = `${s.explain} Cvar: ${s.cvar}.`;
                if (s.kind === "bool") return <Toggle key={s.id} id={`au-${s.id}`} label={s.label} checked={v as boolean} onChange={(x) => set(s.id, x)} hint={hint} />;
                if (s.kind === "choice") return <Choice key={s.id} id={`au-${s.id}`} label={s.label} value={v as number} options={s.options} onChange={(x) => set(s.id, x)} hint={hint} />;
                return <Slider key={s.id} id={`au-${s.id}`} label={s.label} value={v as number} min={s.min} max={s.max} step={s.step} onChange={(x) => set(s.id, x)} hint={`${hint} Default ${s.def}.`} />;
              })}
            </div>
          </Section>
        ))}
      </div>
      <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Toggle id="au-changed" label="Only output settings I changed from the CS2 default" checked={onlyChanged} onChange={setOnlyChanged} />
        <div aria-live="polite">
          <Out slug={SLUG} label="Console commands" value={lines.length ? lines.join("\n") : "// Nothing differs from the CS2 defaults yet."} rows={14} filename="audio.cfg" />
        </div>
        <Note>These are neutral descriptions, not a claim about which values are best: the right EQ profile and isolation depend on your headphones, hearing and preference. Change one setting at a time and listen for footsteps and utility in a private match.</Note>
        <Note>Output and input devices are chosen in Settings &gt; Audio and are not included here, because device identifiers differ on every PC.</Note>
      </div>
    </div>
  );
}
