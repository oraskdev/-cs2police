/** Audio settings builder logic. Cvar names, ranges and defaults: GameTracking-CS2 convar dump, reviewed 2026-12-06. */
import { clamp, cvarLine } from "./cfg.logic";

export type AudioSetting =
  | { id: string; cvar: string; label: string; group: AudioGroup; kind: "range"; min: number; max: number; step: number; def: number; explain: string }
  | { id: string; cvar: string; label: string; group: AudioGroup; kind: "bool"; def: boolean; explain: string }
  | { id: string; cvar: string; label: string; group: AudioGroup; kind: "choice"; def: number; options: { value: number; label: string }[]; explain: string };

export type AudioGroup = "Mix" | "Music" | "Voice";

const vol = (id: string, cvar: string, label: string, def: number, explain: string): AudioSetting =>
  ({ id, cvar, label, group: "Music", kind: "range", min: 0, max: 1, step: 0.01, def, explain });

export const AUDIO_SETTINGS: AudioSetting[] = [
  { id: "volume", cvar: "volume", label: "Master volume", group: "Mix", kind: "range", min: 0, max: 1, step: 0.01, def: 1, explain: "Overall game volume. Everything else is mixed underneath it." },
  { id: "eq", cvar: "snd_headphone_eq", label: "EQ profile", group: "Mix", kind: "choice", def: 0, options: [{ value: 0, label: "Natural" }, { value: 1, label: "Crisp" }, { value: 2, label: "Smooth" }], explain: "Selects a headphone equaliser preset. Natural is the unprocessed mix; Crisp emphasises higher frequencies; Smooth softens them. Which one is easier to hear with depends on your headphones and hearing." },
  { id: "isolation", cvar: "snd_spatialize_lerp", label: "L/R isolation", group: "Mix", kind: "range", min: 0, max: 1, step: 0.01, def: 0, explain: "0 keeps the default blend where a sound on one side is still faintly audible in the other ear. Higher values separate the left and right channels more strongly." },
  { id: "perspective", cvar: "snd_steamaudio_enable_perspective_correction", label: "Perspective correction", group: "Mix", kind: "bool", def: false, explain: "When on, the direction of a sound is adjusted to match where its source appears on your screen rather than its raw angle from your camera." },
  { id: "losefocus", cvar: "snd_mute_losefocus", label: "Mute when the game window is in the background", group: "Mix", kind: "bool", def: true, explain: "Turn off if you want to hear the match accept sound or round start while alt-tabbed." },
  vol("menumusic", "snd_menumusic_volume", "Main menu music", 0.04, "Music in the main menu and other non-gameplay screens."),
  vol("roundstart", "snd_roundstart_volume", "Round start music", 0, "Music that plays as a round begins."),
  vol("roundaction", "snd_roundaction_volume", "Round action music", 0, "Music that plays once the action starts."),
  vol("roundend", "snd_roundend_volume", "Round end music", 0.16, "Win and loss music at the end of a round."),
  vol("mvp", "snd_mvp_volume", "MVP music", 0.16, "The MVP anthem of the round's most valuable player."),
  vol("objective", "snd_mapobjective_volume", "Bomb / hostage music", 0.04, "Objective music, for example after the bomb is planted."),
  vol("tensecond", "snd_tensecondwarning_volume", "Ten-second warning", 0.04, "Cue that plays when ten seconds remain on the bomb or round timer. Many players keep this audible because it carries timing information."),
  vol("deathcam", "snd_deathcamera_volume", "Death camera music", 0.16, "Music that plays over the death camera."),
  { id: "mvpmute", cvar: "snd_mute_mvp_music_live_players", label: "Mute MVP music while players on both teams are alive", group: "Music", kind: "bool", def: false, explain: "Prevents the MVP anthem from covering footsteps when the next round is already live." },
  { id: "voiceenable", cvar: "voice_modenable", label: "Voice chat enabled", group: "Voice", kind: "bool", def: true, explain: "Master switch for hearing and sending voice chat." },
  { id: "voipvolume", cvar: "snd_voipvolume", label: "Voice chat volume", group: "Voice", kind: "range", min: 0, max: 2, step: 0.05, def: 1, explain: "Loudness of other players' voice chat. The cvar accepts up to 2." },
  { id: "muteenemy", cvar: "cl_mute_enemy_team", label: "Mute enemy team", group: "Voice", kind: "bool", def: false, explain: "Blocks all communication from players on the other team." },
  { id: "mutefriends", cvar: "cl_mute_all_but_friends_and_party", label: "Mute everyone except friends and party", group: "Voice", kind: "choice", def: 0, options: [{ value: 0, label: "Off" }, { value: 1, label: "In non-competitive modes" }, { value: 2, label: "In all modes" }], explain: "Only allows communication from Steam friends and members of your matchmaking party." },
  { id: "samplemic", cvar: "voice_always_sample_mic", label: "Keep microphone stream open", group: "Voice", kind: "bool", def: false, explain: "Opens the microphone input when the game launches instead of when you first press push-to-talk, which avoids a short hitch on the first key press on some systems." },
];

export type AudioState = Record<string, number | boolean>;

export const DEFAULT_AUDIO: AudioState = Object.fromEntries(AUDIO_SETTINGS.map((s) => [s.id, s.def]));

export function normalizeAudioValue(s: AudioSetting, v: number | boolean | undefined): number | boolean {
  if (s.kind === "bool") return typeof v === "boolean" ? v : s.def;
  if (s.kind === "choice") return s.options.some((o) => o.value === v) ? (v as number) : s.def;
  return typeof v === "number" && Number.isFinite(v) ? Number(clamp(v, s.min, s.max).toFixed(3)) : s.def;
}

/** Commands for every setting, or only those that differ from the CS2 default. */
export function audioCommands(state: AudioState, onlyChanged = false): string[] {
  const out: string[] = [];
  for (const s of AUDIO_SETTINGS) {
    const v = normalizeAudioValue(s, state[s.id]);
    if (onlyChanged && v === s.def) continue;
    out.push(cvarLine(s.cvar, v));
  }
  return out;
}
