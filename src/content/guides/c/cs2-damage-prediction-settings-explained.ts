import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-damage-prediction-settings-explained",
  title: "CS2 Damage Prediction Settings: Head, Body, Ragdolls",
  description: "What CS2's Predict Head Shot Effects, Predict Body Shot Effects and Predict Kill Ragdolls options do, why predictions are sometimes wrong, and which to turn on.",
  category: "settings",
  summary: "CS2 can show hit effects the moment your client thinks you hit, instead of waiting for the server to confirm. Predict Head Shot Effects (default off) shows the headshot sparks and sound early, Predict Body Shot Effects (default off) does the same for body shots, and Predict Kill Ragdolls (default on) drops a player immediately when a kill is predicted. Predictions feel faster but are occasionally wrong.",
  body: `## Where the settings are

Open **Settings > Game**. The three options are listed together:

| Menu option | Console variable | Default in the current build |
|---|---|---|
| Predict Head Shot Effects | \`cl_predict_head_shot_fx\` | Off |
| Predict Body Shot Effects | \`cl_predict_body_shot_fx\` | Off |
| Predict Kill Ragdolls | \`cl_predict_kill_ragdolls\` | On |

## What prediction means here

When you fire, your game knows where you aimed and where it last saw the enemy. The server decides whether the shot hit, using its own record of positions, and tells your game a few milliseconds later. "Prediction" means your game shows the result it expects straight away instead of waiting for that answer.

Valve's own descriptions in the settings menu:

- **Head shot effects:** predicts the audio and visual effects of head shots, such as sparks and the helmet "dink" sound.
- **Body shot effects:** predicts the audio and visual effects of body shots, such as blood and impact sounds.
- **Kill ragdolls:** targets ragdoll immediately when a kill is predicted. If the prediction turns out to be wrong, the target snaps back to its server-authoritative position.

## The trade-off

Prediction does not change whether you hit. Damage is always decided by the server. What changes is when and whether you see feedback:

- **With prediction on**, feedback appears sooner. That feels responsive, and on a high-ping connection the difference is easy to notice.
- **With prediction off**, you only see effects the server confirmed. You never see a hit that did not happen.

The cost of prediction is the occasional false positive: you see sparks or a falling body, but the server disagreed, for example because the enemy had already moved behind cover on the server's timeline. With kill ragdolls, that shows as an enemy who "dies" and then reappears. If that happens and you stop shooting, it costs you the fight.

## Which to use

- **Kill ragdolls:** keep it on unless you have seen enemies snap back from the dead and it bothered you. With it off, a falling body always means a real kill.
- **Head shot effects:** the headshot sound is a strong signal that tells you to switch targets. If you play on low ping, prediction rarely disagrees with the server and the earlier feedback can help. On high or unstable ping, leave it off.
- **Body shot effects:** less important, because a body shot rarely decides whether you keep firing. Off avoids misleading blood effects.

A simple rule: the worse your ping and packet loss, the more you should rely on confirmed feedback. Check both with the telemetry display described in [how to show FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2).

## Testing your own setup

1. Play a deathmatch with all three on, then one with all three off.
2. Watch for moments where the effects disagreed with the kill feed.
3. Keep the version where you trust what you see.

Rounds you played can be checked afterwards in a demo, which shows the server's version of events; see [how to review your demos](/guides/how-to-review-your-own-cs2-demos).

## Related: how much damage each shot does

These settings only change feedback timing. How much damage a shot actually does depends on the weapon, distance, hitbox and armour. Our [weapon stats pages](/weapons) show the numbers for every gun, read from the game files.
`,
  faq: [
    { q: "Does Predict Head Shot Effects make my shots hit more often?", a: "No. The server decides every hit. The setting only shows the effects of a hit your game expects before the server confirms it." },
    { q: "Why did an enemy fall and then stand up again in CS2?", a: "Predict Kill Ragdolls showed a kill your game expected, but the server did not confirm it, so the player snapped back to the server's position. Turn the option off if you prefer to see only confirmed kills." },
    { q: "Are damage prediction settings on by default?", a: "In the current build only Predict Kill Ragdolls is on by default. Head and body shot effect prediction are off." },
  ],
  sources: [S.convars, S.settingsGame, S.english, S.telemetry],
  relatedTools: ["cs2-console-commands", "cs2-autoexec-generator", "cs2-wall-penetration-reference"],
  relatedGuides: ["cs2-sub-tick-explained", "how-to-show-fps-and-network-stats-in-cs2", "how-damage-works-in-cs2"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
