import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-sub-tick-explained",
  title: "CS2 Sub-Tick Explained: How It Works and What It Changed",
  description: "CS2 sub-tick explained without the myths: what a tick is, how sub-tick timestamps your inputs, what Valve has changed since launch and what you can control.",
  category: "optimization",
  summary: "CS2 servers still simulate the game 64 times per second, but each of your inputs is sent with a precise timestamp, so the server knows the exact moment within a tick that you moved, shot or threw a grenade. Valve's stated goal is that tick rate no longer matters for moving, shooting or throwing. There is no sub-tick setting to enable and no 128-tick option on official servers; what you can control is your frame rate and your connection quality.",
  body: `## Ticks, briefly

An online game cannot simulate the world continuously. The server advances the game in fixed steps called ticks: read everyone's input, move players, resolve shots, send the result. Steam Support states that Counter-Strike 2 uses 64 ticks per second, so one step is about 15.6 milliseconds.

In a purely tick-based game, anything you do between two ticks is treated as if it happened on the next tick. Two players who press fire 10 milliseconds apart can land in the same tick, and a jump pressed at the "wrong" moment within a tick could produce a slightly different throw. That is the reason 128-tick servers were valued in CS:GO: shorter steps meant smaller rounding errors.

## What sub-tick adds

Valve's description on the CS2 page is short: previously the server only evaluated the world in discrete intervals, and with the sub-tick architecture, servers know the exact instant that motion starts, a shot is fired or a grenade is thrown. The section is titled "Moving Beyond Tick Rate" and states that tick rate no longer matters for moving, shooting or throwing.

In plain terms:

1. Your client records the precise time of each input, between ticks.
2. That timestamp travels to the server with the input.
3. When the server processes the tick, it uses the timestamp to work out what the world looked like at that exact moment, and resolves the action there.

So the server still steps 64 times per second, but the result of a shot is calculated for the moment you clicked, not for the tick boundary after it.

## What it does not do

Sub-tick is about the precision of inputs. Several common complaints are about something else.

| Experience | Actual cause |
|---|---|
| Dying just after reaching cover | Network delay. The shooter saw you a little in the past, and the server accepts hits that were valid on their screen |
| An opponent appears and kills you "instantly" | The same delay, combined with the advantage a moving player has over a stationary one online |
| Shots that looked on target missing | Often weapon inaccuracy while moving, or recoil; sometimes packet loss |
| Stutter or rubber-banding | Missed ticks from loss or jitter, visible in the telemetry display |

None of these is fixed by a setting labelled sub-tick, because there is no such setting. They are reduced by a stable connection and a steady frame rate.

## How Valve has adjusted it since launch

Sub-tick has been tuned repeatedly. The release notes record, among others:

| Date | Change |
|---|---|
| 17 October 2023 | Aliases gained sub-tick accuracy |
| 8 November 2023 | Visual and audio feedback from sub-tick input, such as movement acceleration and muzzle flashes, now always renders on the next frame |
| 6 February 2024 | Various adjustments to sub-tick shooting, and a \`cl_ticktiming\` command for printing timing statistics |
| 7 February 2024 | \`cl_interp\` can no longer be changed by players |
| 19 August 2024 | Jump throws made reliable without a bind; binds combining several movement or attack inputs ignored by default |
| 10 September 2024 | Practice matches run in engine loopback mode, removing a tick of delay for the host |
| 16 September 2025 | Improvements to the consistency of sub-tick shooting |
| 21 January 2026 | Jump landing handled with sub-tick precision |
| 18 May 2026 | Further improvement to jump-throw consistency |

We list these to show the direction, not to explain the internals. Valve's notes are brief, and anything more detailed than what they say would be guesswork on our part.

## Why your frame rate matters more than before

Because inputs are timestamped by your client, the client's own timing matters. An input is read when a frame is processed, so a steadier, higher frame rate gives the game more frequent opportunities to register exactly when you clicked. Uneven frame times add a small, variable delay before an input is even seen.

Valve has not published the details, so treat that as a general principle rather than a specification. The practical steps are the same either way:

1. Choose a frame cap your PC can hold consistently. See [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps).
2. Enable the latency mode for your graphics card, as described in the [Reflex and Anti-Lag guide](/guides/nvidia-reflex-and-amd-anti-lag-in-cs2).
3. Watch the slowest frame time in the telemetry display, not only the average.

## What you can control on the network side

- **Tick miss rate.** Turn on the network readout described in [how to show FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2). It shows how many ticks were lost or late in each direction.
- **Buffering.** The setting **Buffering to smooth over packet loss / jitter** (None, 1 tick, 2 ticks) trades a little extra delay for fewer missed ticks. Leave it at None on a clean connection.
- **Connection.** A wired connection removes most jitter. No game setting can compensate for unstable Wi-Fi.

Old interpolation and rate commands are gone. \`cl_updaterate\` and \`cl_cmdrate\` are not in the current build, and \`cl_interp\` only reports a value. Configs that set them do nothing.

## Grenades and movement

Valve's claim for sub-tick includes that grenades "will always land the same way" regardless of tick rate. In practice that took some iteration. Since the August 2024 update a jump throw is consistent when you simply jump and release, with no bind required, and the grenade preview camera can show the result of a jump throw while the jump key is held. The [utility basics guide](/guides/cs2-utility-basics) covers throws in more detail.

The same update is where Valve drew a line on input automation. Binds containing more than one movement or attack command are ignored by default, and hardware features that automate counter-strafing can lead to a kick from a match on Valve's servers. The reasoning given in Valve's post is that these actions are meant to be a skill performed by the player.

## Community servers and 128 tick

Third-party platforms and community servers operate their own servers with their own configurations. We have not verified from a primary source what tick rate any particular platform currently runs or how sub-tick interacts with it, so we make no claim. For Valve's official matchmaking, the documented figure is 64 ticks per second with sub-tick input.
`,
  faq: [
    { q: "Is CS2 64 tick or 128 tick?", a: "Steam Support states that Counter-Strike 2 uses 64 ticks per second. Sub-tick timestamps are added on top of that, so the server can place an input at the exact moment it happened between two ticks." },
    { q: "Can I turn sub-tick off or switch to 128 tick?", a: "No. Sub-tick is part of how the game sends input and has no setting. The old -tickrate launch option and the cl_updaterate and cl_cmdrate variables do not exist in the current build." },
    { q: "Why did I die behind cover if sub-tick is exact?", a: "Sub-tick makes the timing of inputs precise; it does not remove network delay. Your opponent saw you slightly in the past, and the server honours what they saw. Higher ping on either side makes this more noticeable in any online shooter." },
    { q: "Do jump-throw binds still matter?", a: "No. Valve made jump throws consistent without a bind in August 2024 and improved consistency again in May 2026. Binds that combine several movement or attack commands are ignored by default on official servers." },
  ],
  sources: [
    { label: "Valve: Counter-Strike 2 overview page, Moving Beyond Tick Rate", url: "https://www.counter-strike.net/cs2" },
    { label: "Steam Support: Source2 Telemetry HUD (64 ticks per second, tick miss rate)", url: "https://help.steampowered.com/en/faqs/view/5E6F-5B36-5485-F6B9" },
    { label: "CS2 release notes, 8 November 2023: sub-tick visual feedback renders on the next frame", url: "https://store.steampowered.com/news/app/730/view/3800535912282829073" },
    { label: "CS2 release notes, 6 February 2024: sub-tick shooting adjustments, cl_ticktiming", url: "https://store.steampowered.com/news/app/730/view/4064004264605234735" },
    { label: "Valve: Side-stepping Skill, 19 August 2024 (jump throws, input binds)", url: "https://store.steampowered.com/news/app/730/view/6500469346429600836" },
    { label: "CS2 release notes, 16 September 2025: sub-tick shooting consistency", url: "https://store.steampowered.com/news/app/730/view/498332997840273409" },
    { label: "CS2 release notes, 21 January 2026: jump landing uses sub-tick", url: "https://store.steampowered.com/news/app/730/view/511855214544814590" },
  ],
  relatedTools: ["cs2-frame-time-calculator", "cs2-round-timers", "cs2-console-commands", "reaction-time-test"],
  relatedGuides: ["how-to-show-fps-and-network-stats-in-cs2", "cs2-launch-options-that-still-work", "cs2-utility-basics"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
