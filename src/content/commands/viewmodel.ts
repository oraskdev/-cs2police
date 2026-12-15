import { define, NOTES, SRC } from "./types";

export const viewmodelCommands = define("viewmodel", [
  {
    name: "viewmodel_fov",
    type: "cvar",
    def: "60",
    values: "60 to 68",
    summary: "viewmodel_fov sets how wide the first-person weapon model is drawn, from 60 (default) to 68; it does not change your actual field of view.",
    details: [
      "The viewmodel is the pair of hands and the weapon you see at the bottom of the screen. This variable changes the field of view used to draw only that model. A higher value makes the weapon look smaller and further away, which uncovers more of the screen; the default of 60 draws it largest.",
      "It is one of the most misunderstood settings in the game: it has nothing to do with how much of the world you can see. The world field of view in CS2 is fixed for fair play and only varies with aspect ratio. The game clamps viewmodel_fov to the range 60 to 68, so values from old CS:GO configs outside that range are pulled back to the nearest limit.",
      "Most players who change it go straight to 68 for the least obstructive weapon. Combine it with the three offset variables to position the weapon, or pick a starting point with viewmodel_presetpos and adjust from there.",
    ],
    examples: [
      ["viewmodel_fov 68", "Maximum value: the weapon appears smallest and hides the least."],
      ["viewmodel_fov 60", "Default: the weapon appears largest."],
    ],
    related: ["viewmodel_offset_x", "viewmodel_offset_y", "viewmodel_offset_z", "viewmodel_presetpos"],
  },
  {
    name: "viewmodel_offset_x",
    type: "cvar",
    def: "1",
    values: "-2 to 2.5",
    summary: "viewmodel_offset_x in CS2 moves the on-screen model horizontally. Try 2.5 for the outer limit or enter 1 to reset. The range is -2 to 2.5.",
    details: [
      "The x offset slides the weapon sideways. Higher values push it away from the centre of the screen towards the edge on your weapon-hand side; lower values bring it in towards the middle. The allowed range is asymmetric, -2 to 2.5, and the game ignores anything outside it.",
      "Moving the weapon outwards frees up the centre of the screen, which is why 2.5 is such a common choice among players who want a clear view around the crosshair. Bringing it inwards gives a more central look that some players prefer for consistency with other shooters. The offset is purely visual: bullets always leave from the centre of your view regardless of where the model is drawn, and recoil is unaffected. It works together with the y and z offsets and with viewmodel_fov.",
    ],
    examples: [
      ["viewmodel_offset_x 2.5", "Push the weapon as far to the side as the game allows."],
      ["viewmodel_offset_x 1", "Default sideways position."],
      ["viewmodel_fov 68; viewmodel_offset_x 2.5; viewmodel_offset_y 0; viewmodel_offset_z -1.5", "Classic CS2 viewmodel combination. Save your current settings before comparing all four changes."],
    ],
    related: ["viewmodel_offset_y", "viewmodel_offset_z", "viewmodel_fov", "cl_prefer_lefthanded"],
  },
  {
    name: "viewmodel_offset_y",
    type: "cvar",
    def: "1",
    values: "-2 to 2",
    summary: "viewmodel_offset_y moves your weapon model closer to or further from the camera, from -2 to 2; the default is 1.",
    details: [
      "The y offset is depth. Higher values push the weapon forward, away from your eyes, so less of the arms and the body of the gun are visible; lower values pull it back towards the camera, making it larger on screen. The game limits it to between -2 and 2.",
      "Depth interacts strongly with viewmodel_fov: a high field of view already makes the weapon look distant, and pushing the offset forward as well can make it look thin and stretched. If you want a small, unobtrusive weapon, raise the field of view first and then use this offset for fine adjustment. Pulling the weapon back with a negative value is the usual way to recreate the chunkier look of older Counter-Strike versions. Like all viewmodel settings it has no effect on shooting.",
    ],
    examples: [
      ["viewmodel_offset_y 2", "Weapon pushed as far forward as allowed."],
      ["viewmodel_offset_y -2", "Weapon pulled in close to the camera."],
    ],
    related: ["viewmodel_offset_x", "viewmodel_offset_z", "viewmodel_fov", "viewmodel_presetpos"],
  },
  {
    name: "viewmodel_offset_z",
    type: "cvar",
    def: "-1",
    values: "-2 to 2",
    summary: "viewmodel_offset_z raises or lowers your weapon model on screen, from -2 to 2; the default is -1.",
    details: [
      "The z offset is height. Negative values lower the weapon towards the bottom edge of the screen, positive values raise it towards the crosshair. The default of -1 already sits the weapon fairly low, and the limit in each direction is 2.",
      "Lowering the weapon to -2 hides more of it below the screen edge and is the standard choice for players who want maximum visibility, usually together with a high x offset and a viewmodel_fov of 68. Raising it brings the weapon nearer the middle of the view, which can look better on very wide monitors where the model otherwise sits far from where you are looking. Height does not affect where grenades or bullets come from, so choose whatever is least distracting.",
    ],
    examples: [
      ["viewmodel_offset_z -2", "Lowest position; hides as much of the weapon as possible."],
      ["viewmodel_fov 68; viewmodel_offset_x 2.5; viewmodel_offset_y 0; viewmodel_offset_z -1.5", "A typical low-profile setup built from all four settings."],
    ],
    related: ["viewmodel_offset_x", "viewmodel_offset_y", "viewmodel_fov", "viewmodel_presetpos"],
  },
  {
    name: "viewmodel_presetpos",
    type: "cvar",
    def: "1",
    values: "1 Desktop, 2 Classic",
    summary: "viewmodel_presetpos applies one of the built-in weapon position presets: 1 is Desktop (default) and 2 is Classic.",
    details: [
      "Presets are a shortcut that set the viewmodel position for you instead of entering the field of view and three offsets by hand. The current build lists two: Desktop, the default, and Classic. Guides written for CS:GO and early CS2 describe three presets with a Couch option in the middle; that numbering no longer matches the live game, so use the two values listed here.",
      "A preset is a starting point, not a lock. After applying one you can still change viewmodel_fov and the offset variables individually. If you keep an autoexec, put the preset line before your individual offsets so that the fine adjustments are applied last and are not overwritten. The same choice appears in the game settings as the viewmodel position option.",
    ],
    examples: [
      ["viewmodel_presetpos 2", "Switch to the Classic weapon position."],
      ["viewmodel_presetpos 1", "Return to the default Desktop position."],
    ],
    related: ["viewmodel_fov", "viewmodel_offset_x", "viewmodel_offset_y", "viewmodel_offset_z"],
  },
  {
    name: "cl_prefer_lefthanded",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "cl_prefer_lefthanded sets which hand holds your weapon by default: 1 for left, 0 (default) for right.",
    details: [
      "This is the CS2 replacement for the old cl_righthand variable, which does not exist in the current game. It stores your preference: the hand your weapon is drawn in when you spawn. Left-handed viewmodels were added to CS2 in the 25 April 2024 update together with a key to swap hands during play.",
      "The preference and the swap are separate things. This variable is your saved default, while the switchhands command flips the weapon temporarily in the middle of a round, for example to clear the side of the screen you are peeking towards. Many players pick the side that keeps their most common peeks unobstructed, since the weapon model covers a different part of the screen in each hand. The choice has no effect on where your bullets go.",
    ],
    examples: [
      ["cl_prefer_lefthanded 1", "Hold weapons in the left hand by default."],
      ["cl_prefer_lefthanded 0", "Hold weapons in the right hand by default."],
    ],
    related: ["switchhands", "switchhandsleft", "switchhandsright", "viewmodel_offset_x"],
    src: [NOTES.switchHands],
  },
  {
    name: "switchhands",
    type: "command",
    summary: "switchhands swaps your weapon to the other hand immediately; it is bound to H by default.",
    details: [
      "The command flips the viewmodel between the left and right hand each time it runs. Valve added it on 25 April 2024 as the Switch Viewmodel Left/Right Hand key binding and describes it as switching hands temporarily during gameplay. In the default key bindings file it is assigned to the H key.",
      "Because it is a toggle, the result depends on which hand you are currently using. That is fine on a single key, but it is awkward inside scripts or when you want a key that always means the same thing; for those cases Valve added the explicit switchhandsleft and switchhandsright commands a month later. Your long-term preference is stored separately in cl_prefer_lefthanded. A common use is to bind the swap to a key near your movement keys and flip the weapon away from the side you are about to peek, so the gun model does not cover the angle.",
    ],
    examples: [
      ["bind h switchhands", "The default binding: press H to swap hands."],
      ["bind mouse5 switchhands", "Put the swap on a side mouse button instead."],
    ],
    related: ["switchhandsleft", "switchhandsright", "cl_prefer_lefthanded", "bind"],
    src: [NOTES.switchHands, SRC.defaultKeys],
  },
  {
    name: "switchhandsleft",
    type: "command",
    summary: "switchhandsleft moves your weapon to the left hand, no matter which hand it is in now.",
    details: [
      "Valve added this command on 23 May 2024 alongside switchhandsright, a month after the toggle command switchhands. Unlike the toggle, it has a fixed outcome: after it runs, your weapon is in the left hand. Running it again changes nothing.",
      "That predictability is the whole point. With explicit commands you can bind one key for left and another for right and always know what each does, even after dying, changing weapons or swapping with the toggle earlier in the round. A typical arrangement is one dedicated key for each hand, so you can move the weapon to the side away from the corner you are about to peek. Keep in mind that CS2 ignores binds that combine more than one movement or attack action, so give hand switching its own keys instead of stacking it onto your strafe keys.",
    ],
    examples: [
      ["bind leftarrow switchhandsleft", "Left arrow always puts the weapon in the left hand."],
      ["switchhandsleft", "Run once in the console to move the weapon to the left hand."],
    ],
    related: ["switchhandsright", "switchhands", "cl_prefer_lefthanded", "bind"],
    src: [NOTES.switchHandsExplicit, NOTES.multiBinds],
  },
  {
    name: "switchhandsright",
    type: "command",
    summary: "switchhandsright moves your weapon to the right hand, no matter which hand it is in now.",
    details: [
      "This is the mirror of switchhandsleft and was added in the same 23 May 2024 update. It always ends with the weapon in the right hand, which makes it safe to use in a config or on a dedicated key where a toggle would be unpredictable.",
      "Use it when you want a guaranteed reset. For example, if you swap to the left hand for a particular position and want one key that returns you to normal, bind this command to it; pressing it twice by accident does no harm. It does not change your saved preference, which lives in cl_prefer_lefthanded, so the next time you spawn the weapon returns to your preferred hand. If you only ever want a single swap key, the toggle command switchhands is simpler.",
    ],
    examples: [
      ["bind rightarrow switchhandsright", "Right arrow always puts the weapon in the right hand."],
      ["bind leftarrow switchhandsleft; bind rightarrow switchhandsright", "A pair of keys with fixed, predictable results."],
    ],
    related: ["switchhandsleft", "switchhands", "cl_prefer_lefthanded", "bind"],
    src: [NOTES.switchHandsExplicit],
  },
]);
