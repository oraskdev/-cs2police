import { define, NOTES, SRC } from "./types";

export const audioCommands = define("audio", [
  {
    name: "volume",
    type: "cvar",
    def: "1",
    values: "0 to 1",
    summary: "volume is the master sound volume for CS2, from 0 (silent) to 1 (full); the default is 1.",
    details: [
      "This is the same value as the Master Volume slider in the audio settings, expressed as a fraction: 0.5 is 50 percent. Everything the game plays is scaled by it, including footsteps, gunfire, music and voice chat.",
      "Because it is a plain variable, it is handy to adjust from a key. Many players bind two keys to step the volume up and down with incrementvar, or a single key that toggles between a quiet and a loud level for moments when the bomb is planted and listening matters. Keep in mind that lowering the master volume also lowers the sounds you need to hear; if music or voice is the problem, reduce those specifically with their own settings and leave the master where footsteps are comfortable. The value cannot exceed 1, so if the game is too quiet at full volume the fix is in Windows or your audio device, not here.",
    ],
    examples: [
      ["volume 0.5", "Set master volume to 50 percent."],
      ["bind kp_plus \"incrementvar volume 0 1 0.05\"", "Raise master volume by 5 percent per press."],
      ["bind kp_minus \"incrementvar volume 0 1 -0.05\"", "Lower master volume by 5 percent per press."],
    ],
    related: ["snd_voipvolume", "incrementvar", "snd_mute_losefocus", "snd_mute_mvp_music_live_players"],
  },
  {
    name: "snd_voipvolume",
    type: "cvar",
    def: "1",
    values: "0 to 2",
    summary: "snd_voipvolume sets how loud other players' voice chat is, from 0 to 2; the default is 1.",
    details: [
      "The variable scales incoming voice chat only. Game sounds are unaffected. Unusually for a volume setting, the range goes up to 2, so you can boost quiet teammates above the normal level instead of only turning them down.",
      "Finding the right level is a balance. Voice that is too loud covers footsteps at exactly the moments teammates tend to talk; voice that is too quiet makes you miss calls. A sensible method is to set your master volume for comfortable game audio first, then adjust this value in a casual match until a teammate speaking and a nearby footstep are both clearly audible. If the issue is one disruptive individual, mute that player from the scoreboard instead of turning everyone down. To switch voice off entirely, use voice_modenable.",
    ],
    examples: [
      ["snd_voipvolume 0.6", "Quieter voice chat so it does not cover game sounds."],
      ["snd_voipvolume 1.5", "Boost voice chat above the normal maximum."],
    ],
    related: ["voice_modenable", "volume", "cl_mute_enemy_team", "cl_mute_all_but_friends_and_party"],
  },
  {
    name: "voice_modenable",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "voice_modenable switches in-game voice chat on (1, default) or off (0) for you.",
    details: [
      "Setting this to 0 disables voice chat in the game on your side: you stop hearing other players. It is the quickest way to get silence when a lobby turns unpleasant, and because it is a single variable it is easy to put on a key.",
      "A toggle bind is the common use. One key flips voice off when you need to concentrate in a clutch or want a break from a noisy team, and the same key turns it back on. Remember that this is all or nothing. If you only want to silence the other team, or strangers but not friends, the more selective cl_mute_enemy_team and cl_mute_all_but_friends_and_party settings are better choices, and individual players can be muted from the scoreboard. Turning voice off also means missing useful calls, so in team modes treat it as a temporary measure.",
    ],
    examples: [
      ["voice_modenable 0", "Turn in-game voice chat off."],
      ["bind k \"toggle voice_modenable\"", "Press K to switch voice chat off and on."],
    ],
    related: ["snd_voipvolume", "cl_mute_enemy_team", "cl_mute_all_but_friends_and_party", "toggle"],
  },
  {
    name: "voice_loopback",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "voice_loopback plays your own microphone back to you while you transmit when set to 1, so you can check how you sound; it is off by default.",
    details: [
      "With loopback on, whatever your microphone sends is also played through your own headphones. It is a test tool: use it to check that the right input device is selected, that your level is neither too quiet nor distorted, and how much background noise such as a keyboard or fan your teammates are hearing.",
      "Test it somewhere harmless, such as a practice map you started yourself, by holding your push-to-talk key and speaking normally. There is a short delay on the playback, which is normal. Turn it off again when you are done; hearing your own delayed voice during a match is distracting, and with open speakers it can feed back into the microphone. If you hear nothing, check the microphone device and voice settings in the audio menu before assuming the command is broken.",
    ],
    examples: [
      ["voice_loopback 1", "Hear your own microphone while holding push-to-talk."],
      ["voice_loopback 0", "Stop the playback after testing."],
    ],
    related: ["+voicerecord", "snd_voipvolume", "voice_modenable", "volume"],
  },
  {
    name: "snd_mute_losefocus",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "snd_mute_losefocus silences CS2 whenever its window is not in focus when set to 1 (default); set it to 0 to keep hearing the game while alt-tabbed.",
    details: [
      "By default the game goes silent the moment you switch to another window. That is polite behaviour for most software, but it has a real cost in Counter-Strike: if you alt-tab while waiting in a queue, you will not hear the match-found sound, and if you tab out between rounds you will not hear the round start.",
      "Setting the value to 0 keeps game audio playing in the background. This is the standard recommendation for anyone who browses or chats on a second monitor while queueing. The downside is that menu music and other sounds continue while you are doing something else; if that bothers you, lower the menu music volume and keep this setting off. The variable affects audio output only; it does not change how the game renders or performs while unfocused.",
    ],
    examples: [
      ["snd_mute_losefocus 0", "Keep game sound playing when alt-tabbed, so you hear the match accept."],
      ["snd_mute_losefocus 1", "Default: mute the game when another window has focus."],
    ],
    related: ["volume", "fps_max_ui", "snd_mute_mvp_music_live_players", "snd_voipvolume"],
  },
  {
    name: "snd_mute_mvp_music_live_players",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "snd_mute_mvp_music_live_players mutes the MVP anthem whenever players from both teams are still alive at the end of a round; it is off by default.",
    details: [
      "When a round ends, the MVP's music kit anthem plays. Rounds often end while fights are still happening, for example when the bomb explodes or is defused with enemies alive, and the anthem can then drown out footsteps during the few seconds in which you might still take or deal damage and save a weapon.",
      "Enabling this setting silences the anthem in exactly that situation: if at least one player on each team is alive when the round ends, the MVP music is not played. If one team has been eliminated, the music plays as normal. It is a targeted fix that lets you keep MVP music at an enjoyable volume without it ever costing you information, and most competitive players switch it on. It has no effect on other music cues such as the ten-second warning. Those cues have their own volume sliders in the audio settings, which in the current build can be set separately for each game mode following Valve's September 2026 update.",
    ],
    examples: [
      ["snd_mute_mvp_music_live_players 1", "No MVP anthem while both teams still have players alive."],
      ["snd_mute_mvp_music_live_players 0", "Default: always play the MVP anthem."],
    ],
    related: ["volume", "snd_mute_losefocus", "snd_voipvolume", "mp_c4timer"],
  },
  {
    name: "cl_mute_enemy_team",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "cl_mute_enemy_team blocks all communication from players on the enemy team when set to 1; it is off by default.",
    details: [
      "Enabling the setting hides communication from the opposing team as a whole. It is the cleanest way to avoid taunts and arguments in all-chat without giving up communication with your own team.",
      "It is worth knowing how it sits next to the other mute options. This variable deals with the enemy team as a group. cl_mute_all_but_friends_and_party is broader and also silences teammates you do not know. Individual mutes from the scoreboard handle a single disruptive player. Because the enemy team rarely tells you anything useful, there is little to lose by enabling this permanently, and it is one of the most effective settings for keeping your focus on the game. It is stored with your configuration, so you only need to set it once.",
    ],
    examples: [
      ["cl_mute_enemy_team 1", "Hide all communication from the enemy team."],
      ["cl_mute_enemy_team 0", "Default: enemy communication is shown."],
    ],
    related: ["cl_mute_all_but_friends_and_party", "voice_modenable", "snd_voipvolume", "say"],
  },
  {
    name: "cl_mute_all_but_friends_and_party",
    type: "cvar",
    def: "0",
    values: "0 off, 1 in non-competitive modes, 2 in all modes",
    summary: "cl_mute_all_but_friends_and_party lets you hear only Steam friends and party members: 1 applies it in non-competitive modes, 2 in every mode.",
    details: [
      "This is the strongest of the built-in communication filters. When active, communication from anyone who is not on your friends list or in your matchmaking party is blocked, teammates included.",
      "The two levels exist because team play depends on communication. A value of 1 applies the filter only in non-competitive modes such as Casual and Deathmatch, where strangers' voice chat is rarely useful, and leaves competitive matches untouched so you still hear your team's calls. A value of 2 applies it everywhere. Level 2 makes sense if you always queue as a full party and talk on a separate voice program; when you queue alone it will cut you off from your own team, so use it with care. The default of 0 disables the filter.",
    ],
    examples: [
      ["cl_mute_all_but_friends_and_party 1", "Only friends and party in casual modes; competitive unchanged."],
      ["cl_mute_all_but_friends_and_party 2", "Only friends and party in every game mode."],
    ],
    related: ["cl_mute_enemy_team", "voice_modenable", "snd_voipvolume", "volume"],
  },
  {
    name: "+voicerecord",
    type: "command",
    syntax: "bind <key> +voicerecord",
    summary: "+voicerecord is the push-to-talk action: your microphone transmits while the bound key is held (Mouse4 by default).",
    details: [
      "Commands that begin with a plus sign are hold actions. The game runs the plus version when the key goes down and the matching minus version when it is released, so the microphone is open only for as long as you hold the key. Valve's default key bindings assign it to the fourth mouse button.",
      "Push-to-talk on a side mouse button suits most players because it leaves the movement fingers free. If your mouse has no side buttons, pick a key you can hold without lifting a finger from the movement keys, such as a thumb-reachable key. You can bind the action from the keyboard settings or from the console. To hear what your teammates hear when you transmit, enable voice_loopback temporarily and hold the key on a private map. If nobody can hear you, check that voice is enabled and that the right microphone is selected in the audio settings.",
    ],
    examples: [
      ["bind mouse4 +voicerecord", "The default: hold the fourth mouse button to talk."],
      ["bind v +voicerecord", "Use V for push-to-talk instead."],
    ],
    related: ["voice_loopback", "voice_modenable", "bind", "snd_voipvolume"],
    onlySrc: [SRC.defaultKeys],
  },
]);
