import { define, NOTES } from "./types";

export const mouseInputCommands = define("mouse-input", [
  {
    name: "sensitivity",
    type: "cvar",
    def: "1.25",
    values: "0.0001 to 8",
    summary: "sensitivity is your in-game mouse sensitivity multiplier; the default is 1.25 and the current build accepts 0.0001 to 8.",
    details: [
      "Every count your mouse reports is multiplied by this number and by m_yaw (horizontally) or m_pitch (vertically) to produce a turn in degrees. With the default yaw of 0.022, one count turns you 0.022 x sensitivity degrees. That makes the physical distance for a full turn easy to work out: counts per 360 degrees = 360 / (0.022 x sensitivity), and dividing by your mouse DPI gives inches.",
      "As a worked example, 800 DPI at the default 1.25 needs 360 / (0.022 x 1.25) = 13,091 counts, which is 16.4 inches or about 41.6 cm of mouse travel per full turn. The common shorthand eDPI is simply DPI x sensitivity, 1,000 in this case. The same sensitivity value gives the same turn distance as in CS:GO because the yaw constant is unchanged.",
      "The live build limits the value to a maximum of 8, so very high sensitivities at very low DPI need to be rebalanced by raising DPI instead. Scoped weapons are additionally scaled by zoom_sensitivity_ratio.",
    ],
    examples: [
      ["sensitivity 1.25", "The default. At 800 DPI this is about 41.6 cm per 360 degree turn."],
      ["sensitivity 2", "At 400 DPI this is 800 eDPI, about 52 cm per 360 degree turn."],
    ],
    related: ["zoom_sensitivity_ratio", "m_yaw", "m_pitch", "mouse_inverty"],
  },
  {
    name: "zoom_sensitivity_ratio",
    type: "cvar",
    def: "1",
    values: "0.01 to 3",
    summary: "zoom_sensitivity_ratio scales your mouse sensitivity while scoped or zoomed; the default is 1 and the range is 0.01 to 3.",
    details: [
      "When you zoom in with a scoped weapon, the game lowers your effective sensitivity in proportion to the narrower field of view and then multiplies the result by this ratio. At 1, a movement of the mouse covers roughly the same distance on screen whether you are scoped or not, which is why most players leave it alone.",
      "Raise it above 1 if scoped aiming feels sluggish and you want to flick faster with the AWP; lower it if you over-shoot targets while scoped. Small steps matter here, so adjust by 0.05 or 0.1 at a time and test on stationary targets before judging. Note the CS2 name has no trailing suffix: old CS:GO configs that set zoom_sensitivity_ratio_mouse refer to a variable that is not in the current game. The ratio applies to all zoom levels, including the lighter zoom of the AUG and SG 553.",
    ],
    examples: [
      ["zoom_sensitivity_ratio 1", "Default scoped sensitivity."],
      ["zoom_sensitivity_ratio 0.82", "Slower scoped aim, a value some players use to match 360 degree distance more closely."],
    ],
    related: ["sensitivity", "m_yaw", "cl_sniper_auto_rezoom", "cl_debounce_zoom"],
  },
  {
    name: "m_yaw",
    type: "cvar",
    def: "0.022",
    summary: "m_yaw is the horizontal mouse factor: degrees turned per mouse count at sensitivity 1; the default is 0.022.",
    details: [
      "Horizontal turning is calculated as mouse counts x sensitivity x m_yaw. The default of 0.022 has been the Source engine standard for two decades, and every sensitivity converter and cm/360 calculation for Counter-Strike assumes it. Unless you have a specific reason, leave it at the default so that your sensitivity number means the same thing as everyone else's.",
      "The legitimate reason to change it is a stretched resolution. On a 4:3 image stretched to 16:9, horizontal movement looks faster than vertical movement because the picture is widened. Lowering m_yaw to 0.0165 (0.022 x 0.75) makes on-screen horizontal speed match vertical speed again. This is a matter of feel and changes your real turn distance, so your 360 degree distance grows by a third. If you change m_yaw, remember to mention it whenever you share your sensitivity, because the number alone no longer describes your setup.",
    ],
    examples: [
      ["m_yaw 0.022", "Default horizontal factor."],
      ["m_yaw 0.0165", "Compensates for a 4:3 picture stretched to 16:9."],
    ],
    related: ["m_pitch", "sensitivity", "zoom_sensitivity_ratio", "mouse_inverty"],
  },
  {
    name: "m_pitch",
    type: "cvar",
    def: "0.022",
    summary: "m_pitch is the vertical mouse factor: degrees of up or down movement per mouse count at sensitivity 1; the default is 0.022.",
    details: [
      "Vertical aim is calculated as mouse counts x sensitivity x m_pitch. At the default it equals m_yaw, so moving the mouse the same distance up as sideways turns your view by the same angle. That one-to-one relationship is what makes diagonal flicks and spray control predictable.",
      "Changing the pitch factor on its own gives you a different vertical and horizontal sensitivity. A slightly lower pitch makes recoil compensation less twitchy at the expense of slower vertical target changes; most players never need it. If your goal is to reverse the direction of vertical movement, use mouse_inverty; do not try to enter a negative pitch. As with m_yaw, the variable has no enforced range in the current build's variable list, but values far from the default make your sensitivity impossible to compare with anyone else's.",
    ],
    examples: [
      ["m_pitch 0.022", "Default: vertical and horizontal sensitivity are equal."],
      ["m_pitch 0.0198", "Vertical movement 10 percent slower than horizontal."],
    ],
    related: ["m_yaw", "sensitivity", "mouse_inverty", "zoom_sensitivity_ratio"],
  },
  {
    name: "mouse_inverty",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "mouse_inverty reverses vertical mouse movement when set to 1, so pushing the mouse forward looks down; it is off by default.",
    details: [
      "Inverted vertical aiming is the flight-stick convention: push forward to look down, pull back to look up. Players who learned on flight simulators or older console shooters often find it the only natural way to aim, and this variable is the supported way to get it in CS2.",
      "It is the same switch as the Reverse Mouse option in the settings. Using it is cleaner than the old trick of entering a negative m_pitch, because it leaves your pitch factor at the standard value and keeps sensitivity calculations valid. It only affects the vertical axis; horizontal movement is unchanged. The setting is stored with your configuration, so if a friend borrows your account or you paste someone else's config and vertical aim suddenly feels backwards, check this value first.",
    ],
    examples: [
      ["mouse_inverty 1", "Invert the vertical axis: forward looks down."],
      ["mouse_inverty 0", "Standard vertical aiming."],
    ],
    related: ["m_pitch", "m_yaw", "sensitivity", "zoom_sensitivity_ratio"],
  },
  {
    name: "cl_use_opens_buy_menu",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "cl_use_opens_buy_menu makes your use key (E) open the buy menu while you stand in a buy zone when set to 1; it is off by default in the current build.",
    details: [
      "With the setting on, pressing the use key inside a buy zone behaves exactly as if you had pressed the buy menu key. Some players like having two ways to reach the menu at the start of a round.",
      "The reason most guides tell you to keep it off is accidental opens. At the start of a round you often press use for other things, such as picking up a weapon a teammate dropped for you, and having a full-screen menu appear at that moment is disruptive. The live build's default is already off, so you only need this command if an imported config turned it on. The buy menu itself is opened with the buymenu command, which is bound to B in the default key bindings.",
    ],
    examples: [
      ["cl_use_opens_buy_menu 0", "E never opens the buy menu (current default)."],
      ["cl_use_opens_buy_menu 1", "E opens the buy menu while you are in a buy zone."],
    ],
    related: ["buymenu", "bind", "mp_buy_anywhere", "mp_buytime"],
  },
  {
    name: "cl_debounce_zoom",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_debounce_zoom stops a held secondary-fire button from cycling through zoom levels when set to 1 (default); each press changes zoom once.",
    details: [
      "Sniper rifles have more than one zoom level, and secondary fire steps through them. With debounce on, holding the button down counts as a single press: you get one step of zoom and nothing more until you release and press again. With it off, keeping the button held continues to cycle through the zoom levels.",
      "The default protects you from an easy mistake, where a slightly long press takes you past the first zoom level into the second, or all the way back to unscoped, right before a shot. Almost everyone should leave it on. Turning it off is only useful if you deliberately want to move between zoom levels by holding the button. It concerns only how the zoom input is read; it does not alter scope speed, accuracy after scoping or the sensitivity while zoomed, which is handled by zoom_sensitivity_ratio.",
    ],
    examples: [
      ["cl_debounce_zoom 1", "One zoom step per press, even if the button is held (default)."],
      ["cl_debounce_zoom 0", "Holding secondary fire keeps cycling zoom levels."],
    ],
    related: ["cl_sniper_auto_rezoom", "zoom_sensitivity_ratio", "sensitivity", "bind"],
  },
  {
    name: "cl_sniper_auto_rezoom",
    type: "cvar",
    def: "true",
    values: "0 or 1 (false / true)",
    summary: "cl_sniper_auto_rezoom automatically scopes you back in after firing a bolt-action sniper rifle when set to 1 (default).",
    details: [
      "After a shot with the AWP or SSG 08 your view leaves the scope while the bolt is cycled. With auto rezoom on, the game puts you back into the scope at the same zoom level as soon as the weapon is ready. With it off you stay unscoped until you press secondary fire again.",
      "Which is better depends on how you play the rifle. Holding an angle for repeated shots is simpler with the default, because you do not have to re-scope each time. Players who shoot and immediately reposition often turn it off: staying unscoped gives a full field of view and normal movement speed while relocating, and avoids being pulled back into a narrow scope view at a bad moment. Many also cancel the scope manually by quick-switching weapons, which works with either setting.",
    ],
    examples: [
      ["cl_sniper_auto_rezoom 0", "Stay unscoped after each AWP or Scout shot."],
      ["cl_sniper_auto_rezoom 1", "Return to the scope automatically after the bolt cycles (default)."],
    ],
    related: ["cl_debounce_zoom", "zoom_sensitivity_ratio", "lastinv", "sensitivity"],
  },
  {
    name: "cl_allow_multi_input_binds",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    cheats: true,
    summary: "cl_allow_multi_input_binds re-enables binds that fire several movement or attack actions at once, such as jump-throw binds; it is cheat-protected, so it only works with sv_cheats 1.",
    details: [
      "On 19 August 2024 Valve changed how CS2 treats input binds. Any bind that contains more than one movement or attack action is now ignored by default. That covers the classic jump-throw bind and so-called null binds, along with similar scripts. Valve's stated reasoning was that jump-throws had become reliable without scripting, simply by jumping and throwing quickly, so the binds were no longer needed.",
      "This variable is the switch that restores the old behaviour, and it carries the cheat flag. In practice that means it does nothing in matchmaking, Premier or on any server with cheats disabled; you can only turn it on where you control the server and have set sv_cheats 1, for example on a local practice map. It is useful for testing old configs or recording comparisons, not for competitive play. If a jump-throw bind from an old guide silently does nothing, this restriction is the reason, and the fix is to learn the manual jump-throw.",
    ],
    examples: [
      ["sv_cheats 1; cl_allow_multi_input_binds 1", "On your own practice server: allow multi-action binds again."],
      ["cl_allow_multi_input_binds 0", "Default: binds with more than one movement or attack action are ignored."],
    ],
    related: ["bind", "alias", "+jump", "sv_cheats"],
    src: [NOTES.multiBinds, NOTES.multiBindsBlog],
  },
]);
