import { define, NOTES, SRC } from "./types";

const KEYS = [SRC.defaultKeys];

export const bindsConfigCommands = define("binds-config", [
  {
    name: "bind",
    type: "command",
    syntax: "bind <key> \"<command>\"",
    summary: "bind assigns a console command to a key or mouse button, so pressing it runs that command.",
    details: [
      "The command takes a key name and the command to run. If the command contains spaces, wrap it in double quotes. Several commands can be chained in one bind by separating them with semicolons inside the quotes. Typing bind with only a key name prints what that key currently does.",
      "Binds are saved with your settings, so a bind typed into the console persists. Keeping them in an autoexec file is still good practice, because it gives you a readable backup that you can restore after a reinstall or share with a friend. Key names are mostly what you would expect: letters and digits as themselves, plus names such as mouse4, mwheelup, space, shift, ctrl and kp_plus.",
      "One CS2-specific rule catches people out. Since 19 August 2024, a bind that contains more than one movement or attack action is ignored, which rules out jump-throw binds and similar scripts in normal play. Buy binds, weapon slot binds, radar toggles, volume keys and settings toggles are unaffected.",
    ],
    examples: [
      ["bind mouse5 \"slot8\"", "Side mouse button selects the smoke grenade."],
      ["bind n \"toggleradarscale\"", "N switches between your two radar zoom levels."],
      ["bind f \"+lookatweapon\"", "Hold F to inspect your weapon (the default)."],
    ],
    related: ["unbind", "toggle", "alias", "key_listboundkeys", "exec"],
    src: [NOTES.multiBinds],
  },
  {
    name: "unbind",
    type: "command",
    syntax: "unbind <key>",
    summary: "unbind removes whatever command is assigned to a single key.",
    details: [
      "Give it one key name and that key stops doing anything in game. It is the precise tool for removing one binding that gets in your way, without touching the rest of your setup.",
      "Typical uses are clearing a key you keep pressing by accident, such as a quick-save key or a radio menu, and freeing a key before assigning it to something else in a config, although a new bind simply overwrites the old one. If a key seems to do two things, list your bindings with key_listboundkeys to see what is really assigned. Some keys are also given functions by the game outside the bind system, and an unbound key can be assigned again at any time from the keyboard settings or with the bind command. To wipe everything in one go there is unbindall, which is far more drastic.",
    ],
    examples: [
      ["unbind f6", "F6 no longer does anything."],
      ["unbind mwheeldown", "Stop the scroll wheel from switching weapons downwards."],
    ],
    related: ["bind", "unbindall", "binddefaults", "key_listboundkeys"],
  },
  {
    name: "unbindall",
    type: "command",
    summary: "unbindall removes every key binding at once, leaving no key assigned to anything.",
    details: [
      "After this command runs, no key or mouse button does anything in game: you cannot move, shoot or open menus with the keyboard until bindings are restored. It is intended as the first line of a complete config that then defines every bind from scratch, guaranteeing that nothing is left over from a previous setup.",
      "Do not run it casually. If you type it by mistake, the quickest recovery is the binddefaults command, which restores Valve's standard layout, or the reset option in the keyboard settings. In a config, only use unbindall if the file really does contain every bind you need, including movement, the buy menu, voice and the console key; a partial list after an unbindall is the most common way people lock themselves out of basic controls.",
    ],
    examples: [
      ["unbindall", "Remove all key bindings."],
      ["unbindall; binddefaults", "Wipe everything and return to the default layout."],
    ],
    related: ["unbind", "binddefaults", "bind", "exec"],
  },
  {
    name: "binddefaults",
    type: "command",
    summary: "binddefaults resets every key to Valve's default binding.",
    details: [
      "The command reapplies the standard key layout. The defaults are defined in a file that ships with the game: W, A, S and D to move, Space to jump, Ctrl to duck, Shift to walk, B for the buy menu, G to drop, Q for the last weapon, and so on.",
      "Use it as the recovery step after an unbindall, or when an imported config has left your controls in a confusing state and you would rather start again from a known baseline. Any custom binds you made are replaced, so save a copy of your config first if there is anything you want to keep. It only concerns key bindings; settings such as sensitivity, crosshair and video options are not touched.",
    ],
    examples: [
      ["binddefaults", "Restore the default key layout."],
      ["unbindall; binddefaults; exec mybinds", "Start from defaults, then apply your own binds from a file."],
    ],
    related: ["unbindall", "unbind", "bind", "key_listboundkeys"],
    src: KEYS,
  },
  {
    name: "toggle",
    type: "command",
    syntax: "toggle <cvar>",
    summary: "toggle flips an on-off variable to its other state each time it runs.",
    details: [
      "Give it the name of a variable and toggle switches that variable to its other state: on becomes off and off becomes on. The game's own description is exactly that, toggling the specified variable on and off. It saves you from writing two separate commands or an alias for a simple switch.",
      "Put it inside a bind to make it useful during play: a key that mutes and unmutes voice chat, shows or hides the loadout panel, or switches the centre dot of your crosshair. For settings that are not simple switches, such as radar zoom or volume, use incrementvar, which steps a value through a range you choose, or define a pair of aliases. As with any setting change, cheat-protected variables can only be toggled where sv_cheats is on.",
    ],
    examples: [
      ["bind k \"toggle voice_modenable\"", "One key to switch voice chat off and on."],
      ["bind o \"toggle cl_crosshairdot\"", "Switch the crosshair centre dot on and off."],
    ],
    related: ["incrementvar", "bind", "alias", "voice_modenable"],
  },
  {
    name: "incrementvar",
    type: "command",
    syntax: "incrementvar <cvar> <min> <max> <step>",
    summary: "incrementvar adds a fixed step to a variable each time it runs, within a minimum and maximum you set.",
    details: [
      "The command takes four arguments: the variable, the lowest value, the highest value and the amount to add. A negative step counts downwards. Each time it runs, the variable moves by one step within the limits you gave.",
      "The classic use is a pair of volume keys, one stepping the master volume up and one down. It is equally good for nudging sensitivity while testing, or for stepping through viewmodel positions. Choose the limits with care and test the key on a private map first: in Source games a value stepped past one limit has traditionally wrapped round to the other, which would turn full volume into silence at a bad moment.",
    ],
    examples: [
      ["bind kp_plus \"incrementvar volume 0 1 0.05\"", "Each press raises master volume by 5 percent."],
      ["bind kp_minus \"incrementvar volume 0 1 -0.05\"", "Each press lowers master volume by 5 percent."],
    ],
    related: ["toggle", "bind", "volume", "alias"],
  },
  {
    name: "alias",
    type: "command",
    syntax: "alias <name> \"<commands>\"",
    summary: "alias creates a new command name that runs one or more existing commands.",
    details: [
      "An alias gives a name to a line of commands. After defining one, typing the name or binding it to a key runs everything you stored. Aliases can redefine other aliases, which is how two-state toggles are built: each state runs its commands and then repoints a shared name at the other state.",
      "Aliases are not saved. They exist only until you close the game, so they have to live in a config file that runs at startup, normally your autoexec. An alias whose name starts with a plus sign can have a matching minus version, giving you a hold-style action for a key.",
      "CS2 restricts what aliases can do in play. Since 19 August 2024, input binds that combine more than one movement or attack action are ignored, so jump-throw aliases and null-movement scripts no longer work outside servers with cheats enabled. Aliases remain useful for buy shortcuts, settings presets and practice helpers.",
    ],
    examples: [
      ["alias \"nades\" \"slot6; slot7; slot8\"", "Define a name that runs several commands in order."],
      ["alias \"+scorenet\" \"+showscores; cl_hud_telemetry_ping_show 2\"; alias \"-scorenet\" \"-showscores; cl_hud_telemetry_ping_show 1\"", "A hold action: show ping only while the scoreboard key is held."],
    ],
    related: ["bind", "exec", "toggle", "cl_allow_multi_input_binds"],
    src: [NOTES.multiBinds],
  },
  {
    name: "exec",
    type: "command",
    syntax: "exec <file>",
    summary: "exec runs every line of a config (.cfg) file from the game's cfg folder.",
    details: [
      "A config file is a plain text file of console commands, one per line. exec reads the named file and runs it as if you had typed each line. You can leave off the .cfg extension. Files are looked up in the game's cfg folder, which for CS2 is game/csgo/cfg inside the installation directory.",
      "This is how autoexec files and practice configs work. A file called autoexec.cfg holds your personal settings and binds; a separate practice file can hold the long list of server settings for a private grenade session, so that one short command sets everything up. Lines beginning with two slashes are comments and are ignored, which lets you document what each section does.",
      "If nothing seems to happen, the usual causes are a wrong folder, a file saved as name.cfg.txt by a text editor, or a typing mistake in the name. The console prints a message when a file cannot be found. Settings that are locked while connected, such as fps_max, will not change if you run the file in the middle of a match.",
    ],
    examples: [
      ["exec autoexec", "Run autoexec.cfg from the cfg folder."],
      ["bind f8 \"exec practice\"", "One key to load your practice config."],
    ],
    related: ["host_writeconfig", "alias", "bind", "echo"],
  },
  {
    name: "host_writeconfig",
    type: "command",
    summary: "host_writeconfig saves your current settings and key bindings to disk immediately.",
    details: [
      "The game writes your configuration on its own at certain moments, such as when you quit normally. This command forces the write right now. The game's description is short: it saves out the user config values.",
      "It is most often seen as the last line of an autoexec, where it makes sure that everything the file just changed is committed, so the settings survive even if the game later crashes. It is also worth running by hand after a long session of adjusting binds in the console. A related command, host_writeconfig_with_prompt, was added on 30 January 2026 for community maps: it asks the player for permission before saving settings a map has changed, such as radar or viewmodel values. For your own use, the plain command is the one you want.",
    ],
    examples: [
      ["host_writeconfig", "Save current settings and binds now."],
      ["exec autoexec; host_writeconfig", "Apply your autoexec and commit the result."],
    ],
    related: ["exec", "bind", "alias", "quit"],
    src: [NOTES.writeConfigPrompt],
  },
  {
    name: "key_listboundkeys",
    type: "command",
    summary: "key_listboundkeys prints every key that has a binding, together with the command it runs.",
    details: [
      "The output is a complete list of your current bindings, one key per line. It is the fastest way to audit a setup: to check that an imported config did what you expected, to find out which key an action ended up on, or to spot a leftover bind you had forgotten about.",
      "The list can be long, so run the clear command first to make it easier to read, or use condump afterwards to save the console text to a file. If you are looking for one specific action, the companion command key_findbinding takes a command string and tells you which key it is bound to. Both commands only read your bindings and change nothing, so they are safe to run at any time, including in the middle of a match.",
    ],
    examples: [
      ["key_listboundkeys", "List all current key bindings."],
      ["clear; key_listboundkeys", "Clear the console first for a clean list."],
    ],
    related: ["bind", "unbind", "binddefaults", "unbindall"],
  },
  {
    name: "echo",
    type: "command",
    syntax: "echo <text>",
    summary: "echo prints a line of text to the console.",
    details: [
      "On its own the command is trivial: whatever you type after it appears in the console. Its value is inside config files, where it works as a status message. Put an echo line at the end of your autoexec and you can see at a glance, the next time you open the console, that the file ran all the way through.",
      "If the message is missing, you know the file was not found or stopped early. Echo lines at the start of each section also make a long practice config easier to debug, because the console shows how far it got. In toggle scripts built with alias, an echo in each state tells you which state you just switched to. The text is only printed locally; it is never sent to other players, unlike say.",
    ],
    examples: [
      ["echo autoexec loaded", "Confirmation line to place at the end of a config."],
      ["alias \"radar_far\" \"cl_radar_scale 0.4; echo Radar: zoomed out\"", "Report which preset a script just applied."],
    ],
    related: ["exec", "alias", "say", "host_writeconfig"],
  },
  {
    name: "+jump",
    type: "command",
    syntax: "bind <key> +jump",
    summary: "+jump is the jump action; it is bound to Space by default and is often added to the mouse wheel as well.",
    details: [
      "Like every command with a plus prefix, it is a hold action designed to be bound to a key, and Valve's default layout puts it on the space bar. Many players add a second binding on the scroll wheel, because rolling the wheel sends several jump presses in quick succession, which makes it easier to hit the timing window for a bunnyhop.",
      "CS2's jump handling changed on 21 January 2026. A jump press now counts as a successful bunnyhop if it lands inside a short window centred on the moment you touch the ground, set by sv_bhop_time_window, and repeated presses that come too close together are penalised by sv_jump_spam_penalty_time. Server operators can restore the older behaviour with sv_legacy_jump.",
      "Jump-throw binds are a separate matter: a bind that combines jumping with an attack action has been ignored by the game since August 2024. Valve made manual jump-throws consistent instead, so jump and release the grenade in quick succession.",
    ],
    examples: [
      ["bind space +jump", "The default jump key."],
      ["bind mwheeldown +jump", "Also jump with scroll wheel down."],
    ],
    related: ["+duck", "bind", "sv_legacy_jump", "cl_allow_multi_input_binds", "sv_enablebunnyhopping"],
    onlySrc: [SRC.defaultKeys, NOTES.jump2026, NOTES.multiBinds],
  },
  {
    name: "+duck",
    type: "command",
    syntax: "bind <key> +duck",
    summary: "+duck is the crouch action; it is bound to Ctrl by default and you crouch for as long as the key is held.",
    details: [
      "Crouching lowers your profile, steadies your aim and is required for certain jumps, since ducking in the air lets you clear higher obstacles. The action is a hold command: the game crouches when the key goes down and stands when it is released. Valve's default binding is the Ctrl key.",
      "Where you put it is a comfort decision. Ctrl with the little finger is standard, but some players move crouch to a thumb mouse button or to C, especially if Ctrl is awkward on their keyboard. If you would rather press once to crouch and again to stand, the game offers a toggle option in the keyboard settings; you do not have to build that with a script. Avoid combining crouch with a jump or attack in one bind: binds with more than one movement or attack action have been ignored since August 2024, which is why old crouch-jump binds no longer work.",
    ],
    examples: [
      ["bind ctrl +duck", "The default crouch key."],
      ["bind mouse5 +duck", "Crouch with a side mouse button."],
    ],
    related: ["+jump", "bind", "cl_allow_multi_input_binds", "unbind"],
    onlySrc: [SRC.defaultKeys, NOTES.multiBinds],
  },
  {
    name: "slot1",
    type: "command",
    summary: "slot1 selects your primary weapon; it is the 1 key by default, and slot2 to slot13 select the other inventory slots.",
    details: [
      "The slot commands are how weapon keys work. The current build has slot1 through slot13, and Valve's default layout binds the number keys 1 to 9 to slot1 to slot9, 0 to slot10 and X to slot12. Slots 1 to 5 are the familiar groups: primary weapon, pistol, knife, grenades and the bomb.",
      "The higher slots are the reason most players edit these binds. They select individual grenade types directly, so a key press gives you exactly the grenade you want without cycling. The mapping used by the game's key settings is slot6 for the HE grenade, slot7 for the flashbang, slot8 for the smoke, slot9 for the decoy and slot10 for the molotov or incendiary. Binding those to comfortable keys or mouse buttons is one of the most worthwhile changes you can make.",
      "Slot commands are plain selections, so they are not affected by the restriction on multi-action binds, and you may put a slot command on any key.",
    ],
    examples: [
      ["bind 1 slot1", "The default: 1 selects the primary weapon."],
      ["bind mouse4 slot8; bind mouse5 slot7", "Smoke and flashbang on the side mouse buttons."],
      ["bind c slot10", "Molotov or incendiary on C."],
    ],
    related: ["lastinv", "bind", "drop", "cl_showloadout"],
    src: KEYS,
  },
  {
    name: "lastinv",
    type: "command",
    summary: "lastinv switches to the weapon you were holding previously; it is bound to Q by default.",
    details: [
      "Press it once and you swap to your last-used weapon; press it again and you swap back. Valve's default layout assigns it to Q, which is why the technique of rapidly switching away from a weapon and back is known as quick-switching.",
      "The main practical uses are with sniper rifles and grenades. After an AWP shot, a quick switch to another weapon and back cancels the scope view and returns you to the rifle unscoped, which helps when repositioning. After throwing a grenade, one press returns you to your gun without having to think about which slot it was in. Because it depends on history, the result is occasionally surprising after picking up or dropping weapons; if you need certainty, a direct slot bind is more predictable.",
    ],
    examples: [
      ["bind q lastinv", "The default quick-switch key."],
      ["bind mouse4 lastinv", "Quick-switch on a side mouse button."],
    ],
    related: ["slot1", "drop", "cl_sniper_auto_rezoom", "bind"],
    src: KEYS,
  },
  {
    name: "drop",
    type: "command",
    syntax: "bind <key> drop",
    summary: "drop throws the weapon or item you are holding onto the ground; it is bound to G by default.",
    details: [
      "Dropping is a core part of the economy game. You drop a rifle to a teammate who cannot afford one, hand the bomb to a player with a better position, or throw down a weapon to pick up a better one from the floor. Valve's default layout puts the action on G.",
      "What can be dropped depends on the server's rules. The knife cannot normally be dropped, and servers control that with mp_drop_knife_enable; grenades are governed by mp_drop_grenade_enable. When you want to give a teammate a specific gun, select it first with its slot key and then drop, since the command always acts on what is in your hands. In the buy menu, CS2 also lets you buy directly for a teammate, which is often quicker than buying and dropping during a short buy time.",
    ],
    examples: [
      ["bind g drop", "The default drop key."],
      ["bind mouse3 drop", "Drop with the mouse wheel button."],
    ],
    related: ["slot1", "lastinv", "buymenu", "bind"],
    onlySrc: [SRC.defaultKeys, SRC.convars],
  },
  {
    name: "buymenu",
    type: "command",
    summary: "buymenu opens or closes the buy menu; it is bound to B by default.",
    details: [
      "The command shows or hides the main buy menu. It only does something useful while buying is allowed: inside a buy zone and within the buy time at the start of a round, unless the server has relaxed those rules.",
      "Most players never need to change the default B key, but the command is handy to know when a config has removed it or when you want a second key. On a practice server you will usually pair it with mp_buy_anywhere and a long mp_buytime so the menu works wherever you are standing and for the whole session. There is also an option, cl_use_opens_buy_menu, that makes the use key open the menu in a buy zone; it is off by default. One timing rule to be aware of from the July 2025 notes: buy binds are disabled during the halftime freeze phase.",
    ],
    examples: [
      ["bind b buymenu", "The default buy menu key."],
      ["mp_buy_anywhere 1; mp_buytime 9999", "On your own server: allow buying anywhere for the whole round."],
    ],
    related: ["cl_use_opens_buy_menu", "mp_buy_anywhere", "mp_buytime", "bind"],
    src: [SRC.defaultKeys, NOTES.buyBinds],
  },
  {
    name: "player_ping",
    type: "command",
    summary: "player_ping marks a spot for teammates in CS2. Use bind mouse3 player_ping to restore the default ping or replace mouse3 with another key.",
    details: [
      "A ping is a quick, silent way to point at something: a position to watch, a dropped weapon, the spot where you saw an enemy. The command creates the marker where your crosshair is aimed. Valve's default layout assigns it to the middle mouse button.",
      "Pings work best alongside a short voice or radio call, since the marker shows where but not what. They are especially useful when playing with people who do not share your language or your names for map locations. If the middle mouse button is awkward to press during a fight, or you use it for something else, move the command to a key you can reach easily. If you find other players' pings noisy, the game has a setting to quieten them; you do not need to unbind your own.",
    ],
    examples: [
      ["bind mouse3 player_ping", "The default ping button."],
      ["bind x player_ping", "Ping with X instead."],
    ],
    related: ["+radialradio", "bind", "say", "cl_teamid_overhead_mode"],
    src: KEYS,
  },
  {
    name: "+radialradio",
    type: "command",
    syntax: "bind <key> +radialradio",
    summary: "+radialradio opens the radial chat wheel while the key is held; it is bound to C by default.",
    details: [
      "Hold the key and a wheel of preset messages appears; move the mouse towards one and release to send it. It is the quick way to make standard calls without typing or speaking. Valve's default layout binds this first wheel to C and a second one, +radialradio2, to V; a third, +radialradio3, exists but has no default key.",
      "The contents of the wheels are chosen in the game settings, so you can fill them with the calls you actually use. As a hold action, the command needs to be bound to a key to be of any use; typing it into the console is not practical. If C is where you prefer to put crouch or a grenade, move the wheel to another key, or unbind it if you never use it, to avoid opening it by accident in a fight.",
    ],
    examples: [
      ["bind c +radialradio", "The default chat wheel key."],
      ["bind v +radialradio2", "The default key for the second wheel."],
    ],
    related: ["player_ping", "say", "bind", "unbind"],
    src: KEYS,
  },
  {
    name: "say",
    type: "command",
    syntax: "say <message>",
    summary: "say sends a text chat message to everyone in the match; say_team sends it to your team only.",
    details: [
      "The command posts whatever follows it to all-chat, exactly as if you had typed it into the chat box. Its sibling say_team does the same for team chat. The chat boxes themselves are opened by the messagemode and messagemode2 actions, which Valve's default layout binds to Y and U.",
      "The reason to use the command form is binds. A key bound to say_team with a short message gives you a one-press call, such as announcing that you are saving or asking for a drop. Keep such binds few and useful: repeated or spammy chat binds are irritating for everyone and can get you muted or reported. Remember that say reaches the enemy team too, so anything tactical belongs in say_team. Whether the dead can talk to the living is decided by the server's talk settings.",
    ],
    examples: [
      ["say gl hf", "Send a message to everyone."],
      ["bind f2 \"say_team Need a drop please\"", "One key for a team chat request."],
    ],
    related: ["bind", "echo", "+radialradio", "cl_mute_enemy_team"],
    src: KEYS,
  },
]);
