import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "cs2-network-settings-explained",
  title: "CS2 Network Settings Explained: Bandwidth, Ping, Buffer",
  description: "What CS2's three network settings do: Max Acceptable Game Traffic Bandwidth (rate), Max Acceptable Matchmaking Ping and packet-loss buffering, with values to use.",
  category: "settings",
  summary: "CS2 has three network settings under Settings > Game. Max Acceptable Game Traffic Bandwidth (the rate command) caps how much data servers send you; leave it on the highest your connection handles. Max Acceptable Matchmaking Ping limits which official servers matchmaking prefers. Buffering adds one or two ticks of delay in exchange for fewer missed ticks on an unstable connection.",
  body: `## Where they are

Open **Settings > Game**. The network options sit together with the telemetry display options. All three are ordinary settings; none of them needs the console, and none is cheat-protected.

| Menu name | Console variable | Default |
|---|---|---|
| Max Acceptable Game Traffic Bandwidth | \`rate\` | 80000 |
| Max Acceptable Matchmaking Ping | \`mm_dedicated_search_maxping\` | 150 (range 25 to 350) |
| Buffering to smooth over packet loss / jitter | \`cl_net_buffer_ticks\` | 0 (None) |

## Max Acceptable Game Traffic Bandwidth

Valve's tooltip explains this one well: it sets how much game traffic the server sends to you. A lower setting can help if your provider or router drops packets when traffic peaks, but too low a setting delays updates when a lot is happening, such as when many players are visible at once.

The menu choices, and the \`rate\` value each one writes:

| Menu choice | \`rate\` |
|---|---|
| Extremely restricted | 98304 |
| Below 1.0 Mbps | 131072 |
| Up to 1.5 Mbps | 196608 |
| Up to 2.0 Mbps | 262144 |
| Up to 2.5 Mbps | 327680 |
| 3 Mbps | 393216 |
| 4 Mbps | 524288 |
| Unrestricted | 786432 |

Game traffic is tiny compared with any modern broadband connection. Pick the highest choice and only step down if the telemetry display shows packet loss that appears during busy moments of a round and disappears when fewer players are on screen.

## Max Acceptable Matchmaking Ping

This decides which official servers matchmaking will put you on. According to Valve's tooltip, if there are official servers within your setting, matchmaking always uses them; if there are none, it falls back to the next nearest server, which can exceed your setting.

- A **low value** keeps you on nearby servers but can make queues longer at quiet times, because fewer players share your servers.
- A **high value** widens the pool and can shorten queues, at the cost of matches on servers further away.

A reasonable starting point is a little above the ping you see to your nearest region in the telemetry display. If queues are slow, raise it in steps of 25. See [long matchmaking queue](/guides/fix-cs2-long-matchmaking-queue) for other causes of slow queues.

## Buffering to smooth over packet loss / jitter

This adds a small reserve of server snapshots and of your own commands. Valve's tooltip states the trade-off: it reduces the rate of missed ticks, but increases your effective ping.

- **None** is right for a stable, wired connection.
- **1 tick** helps if the telemetry display regularly shows missed ticks from loss or jitter.
- **2 ticks** is for connections where one tick is not enough.

At 64 ticks per second, one tick is about 15.6 milliseconds of extra delay. Buffering hides the symptom; if you need it on every server, find the cause with our [packet loss guide](/guides/fix-cs2-packet-loss-and-high-ping).

## How to see whether a change helped

Turn on the telemetry readout (ping, frame time and network problems) as described in [how to show FPS and network stats](/guides/how-to-show-fps-and-network-stats-in-cs2). Play a few rounds on the same server type before and after a change, and compare the missed-tick percentages and how often they appear. One match is not enough to judge, because server load and your route vary.

## Settings that no longer exist

Old CS:GO network commands such as \`cl_cmdrate\`, \`cl_updaterate\` and \`cl_interp_ratio\` tuning do not do anything useful in CS2: the server runs at 64 ticks with sub-tick input, and interpolation can no longer be changed by players since February 2024. Network "configs" built around them can be deleted.
`,
  faq: [
    { q: "What rate should I use in CS2?", a: "The highest menu option, Unrestricted (rate 786432), unless you see packet loss that only appears when the screen is busy. Then step down one option at a time." },
    { q: "Does Max Acceptable Matchmaking Ping lower my ping?", a: "No. It only decides which official servers matchmaking prefers. If no server meets it, you are placed on the next nearest one." },
    { q: "Should I enable buffering in CS2?", a: "Only if the telemetry display shows frequent missed ticks. One tick adds about 15.6 ms of effective delay, so leave it on None on a stable connection." },
  ],
  sources: [S.settingsGame, S.english, S.convars, S.telemetry],
  relatedTools: ["cs2-console-commands", "cs2-autoexec-generator", "status"],
  relatedGuides: ["fix-cs2-packet-loss-and-high-ping", "how-to-show-fps-and-network-stats-in-cs2", "fix-cs2-long-matchmaking-queue"],
  published: "2026-12-09",
  updated: "2026-12-09",
};
