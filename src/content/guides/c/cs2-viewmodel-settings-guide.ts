import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-viewmodel-settings-guide",
  title: "CS2 Viewmodel Settings: FOV, Offsets and Left Hand",
  description: "Every CS2 viewmodel command with its allowed range in the current build: viewmodel_fov, the three offsets, presets, left-handed mode and the switch-hands key.",
  category: "settings",
  summary: "The viewmodel is your weapon and arms on screen. In the current build viewmodel_fov runs from 60 to 68, viewmodel_offset_x from -2 to 2.5, and offset_y and offset_z from -2 to 2. A smaller, lower and further-right viewmodel shows more of the screen; nothing about it changes where bullets go.",
  body: `## What the viewmodel changes, and what it does not

The viewmodel is purely visual. Moving the gun further away or to the side shows more of the screen around your crosshair, especially in the bottom right corner, but it does not change accuracy, recoil, spread or where bullets land. It is a comfort setting: pick something that does not hide angles you watch and that you like looking at.

## The commands and their ranges

These are the limits in the current CS2 build. Values outside them are clamped to the nearest limit.

| Command | Default | Allowed range | Effect |
|---|---|---|---|
| \`viewmodel_fov\` | 60 | 60 to 68 | Higher values make the weapon smaller and further away |
| \`viewmodel_offset_x\` | 1 | -2 to 2.5 | Higher moves the weapon right, lower moves it towards the centre |
| \`viewmodel_offset_y\` | 1 | -2 to 2 | Higher moves it forward, lower pulls it back towards you |
| \`viewmodel_offset_z\` | -1 | -2 to 2 | Higher moves it up, lower moves it down |
| \`viewmodel_presetpos\` | 1 | 1, 2, 3 | Loads one of Valve's presets: Desktop, Couch, Classic |

The x range is wider to the right than to the left, so you cannot push the gun as far into the centre as you can to the side.

## Setting it up

The settings menu only offers the three presets, under **Settings > Game > Viewmodel Position**. For the FOV and offsets, use the console:

1. Enable the console (see [how to enable the console](/guides/how-to-enable-the-cs2-console)).
2. Start a private match or offline game with a rifle in hand, so you can see the effect.
3. Type the commands one at a time and look at the result:

\`\`\`
viewmodel_fov 68
viewmodel_offset_x 2.5
viewmodel_offset_y 0
viewmodel_offset_z -1.5
\`\`\`

4. Adjust one value at a time. When you are happy, your values are saved with your settings automatically.

The [viewmodel generator](/cs2-viewmodel-generator) previews the effect of each value and writes the commands for you.

## A few common setups

- **Maximum visibility:** \`viewmodel_fov 68\`, \`viewmodel_offset_x 2.5\`, \`viewmodel_offset_y 0\`, \`viewmodel_offset_z -1.5\`. The gun is small and tucked into the corner.
- **Classic look:** \`viewmodel_presetpos 3\`, which loads the Classic preset.
- **Closer and centred:** \`viewmodel_fov 60\` with \`viewmodel_offset_x 0\`. More of the weapon is visible, which some players prefer for watching the weapon model and animations.

These are starting points, not recommendations; there is no measurable advantage between them beyond how much screen the gun covers.

## Left-handed viewmodel

CS2 can show the weapon on the left side:

- **Settings > Game > Preferred Viewmodel Left/Right Handedness** (stored as \`cl_prefer_lefthanded\`) sets the default hand.
- The **Switch Hands** action (\`switchhands\`) flips the current weapon between hands. Bind it to a key under **Settings > Keyboard / Mouse** if you want to swap mid-round, for example when holding an angle on the left side of your screen.

A left-handed model blocks the left corner instead of the right one, which can help on positions where you mostly look around a corner to your left.

## Bob and recoil animation

CS:GO commands such as \`cl_bob_lower_amt\`, \`cl_bobamt_lat\` and \`cl_bobamt_vert\` are not in the current CS2 build, so you cannot reduce weapon bobbing with them. Old configs that contain them simply print an unknown command message.

## Keep a copy

Put your four viewmodel lines in an [autoexec](/guides/how-to-create-a-cs2-autoexec), so they come back after a reinstall. The values are per player, so they also follow you if you copy your account's config to another PC.
`,
  faq: [
    { q: "What is the maximum viewmodel FOV in CS2?", a: "68. The current build allows viewmodel_fov from 60 to 68, with 60 as the default." },
    { q: "Does the viewmodel affect recoil or accuracy?", a: "No. It only changes how the weapon is drawn on your screen. Bullets, spread and recoil are the same with any viewmodel." },
    { q: "How do I switch the gun to the left hand in CS2?", a: "Set Preferred Viewmodel Left/Right Handedness in Settings > Game, or bind the Switch Hands action to a key to flip it at any time." },
    { q: "Do cl_bob commands work in CS2?", a: "No. The CS:GO bob commands such as cl_bob_lower_amt are not in the current build." },
  ],
  sources: [S.convars, S.commands, S.settingsGame, S.settingsKbMouse],
  relatedTools: ["cs2-viewmodel-generator", "cs2-autoexec-generator", "cs2-keybind-generator"],
  relatedGuides: ["how-to-enable-the-cs2-console", "how-to-create-a-cs2-autoexec", "cs2-hud-and-radar-settings-guide"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
