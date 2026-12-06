import type { Guide } from "../types";

export const guide: Guide = {
  slug: "how-to-show-fps-and-network-stats-in-cs2",
  title: "How to Show FPS and Network Stats in CS2 (Telemetry HUD)",
  description: "How to show FPS, frame time, ping and packet loss in CS2 with the Telemetry settings, what each number means, and the console commands behind them.",
  category: "optimization",
  summary: "Open Settings > Game > Telemetry and set Show frame time and FPS, Show ping and Show network problems to Always. That is CS2's replacement for net_graph, which no longer exists. For a bare FPS counter you can also type cl_showfps 1 in the console.",
  body: `## The quick way

1. Open **Settings** and choose the **Game** tab.
2. Scroll to the **Telemetry** section.
3. Set **Show frame time and FPS** to **Always**.
4. Set **Show ping** to **Always**.
5. Set **Show network problems (ticks missed due to loss / jitter)** to **Always**, or leave it on **If conditions are poor**.

The readout appears in the top corner of the HUD during a match. Each option has the same three values: **Never**, **If conditions are poor** and **Always**.

## Every Telemetry option

| Option in the menu | What it shows |
|---|---|
| Show frame time and FPS | Slowest recent frame time in milliseconds and average FPS |
| Frame time warning threshold | The frame time above which the display counts conditions as poor |
| Show ping | Your latency to the server in milliseconds |
| Show network problems (ticks missed due to loss / jitter) | The share of ticks that did not arrive in time, in each direction |
| Network tick miss rate warning threshold | The miss rate above which the network counts as poor |
| Show network jitter / misdelivery graph | A graph of how late or early packets arrive |
| Use the detailed network quality display | A fuller breakdown of the network numbers |

The thresholds matter for the middle value. With **If conditions are poor**, the readout stays hidden until a frame takes longer than your frame time threshold or the miss rate passes your network threshold. That is a tidy setup once you know your normal numbers: nothing on screen in a healthy match, and an immediate hint when something goes wrong.

## Reading the numbers

### Frame time and FPS

Steam Support's article on the display explains the pair: the left number is the maximum frame time, which is to say the slowest frame in the recent window, and the right number is the average FPS.

Average FPS tells you how fast the game runs in general. The slowest frame tells you how it feels. At an average of 250 FPS a typical frame takes 4 ms; if the left number regularly shows 15 ms, some frames are taking almost four times as long as the rest, and you will notice that as stutter even though the average looks excellent. The [frame time calculator](/cs2-frame-time-calculator) converts between the two units.

### Ping

Ping is the round trip time between you and the server. It mostly depends on distance and routing, and no in-game setting lowers it. The related **Max Acceptable Matchmaking Ping** option on the same Game tab only controls which servers matchmaking will consider for you.

### Tick miss rate

The up and down arrows show the percentage of ticks that were missed in each direction: upstream is your input reaching the server, downstream is the server's updates reaching you. Steam Support notes that Counter-Strike 2 uses 64 ticks per second, so a miss is a 64th of a second of information that arrived late or not at all.

A miss can come from a lost packet or from jitter, where a packet arrives but too late to be used. Since November 2024 the display counts both, because the effect on the game is the same.

Steam Support recommends a warning threshold somewhere between 0.1% and 0.5%.

## If the network numbers are bad

The Game tab has a setting for this: **Buffering to smooth over packet loss / jitter**, with the values None, 1 tick and 2 ticks. It makes the game hold a small reserve of updates, so that a late packet can still be used. The tooltip is honest about the price: it reduces missed ticks but increases your effective ping, because everything you see is delayed by the buffered amount.

A reasonable approach:

1. Leave it at **None** on a stable wired connection.
2. If the miss rate stays above your threshold, try **1 tick** and watch the number for a few matches.
3. Use **2 ticks** only if one is not enough.

The console variable behind it is \`cl_net_buffer_ticks\`. It replaced manual interpolation tuning: \`cl_interp\` has not been settable since February 2024.

Buffering treats the symptom. If the miss rate is high on every server, the cause is usually local, such as Wi-Fi, another device saturating the connection, or a faulty cable.

## Console commands

| Command | Values | Notes |
|---|---|---|
| \`cl_showfps\` | 0 off, 1 FPS, 2 smoothed FPS, 3 server frame time, 4 FPS with logging to a file | A plain counter at the top of the screen |
| \`cl_hud_telemetry_frametime_show\` | 0 never, 1 if poor, 2 always | Same as the menu option |
| \`cl_hud_telemetry_ping_show\` | 0, 1, 2 | Same as the menu option |
| \`cl_hud_telemetry_net_misdelivery_show\` | 0, 1, 2 | Network problems readout |
| \`cl_hud_telemetry_serverrecvmargin_graph_show\` | 0, 1, 2 | The jitter graph. This is what replaced \`cq_netgraph\` |
| \`cl_hud_telemetry_net_detailed\` | 0, 1, 2 | Detailed network quality display |
| \`fps_max\` | 0 or a number | Frame cap. Default 120. Cannot be changed while connected to a server |
| \`cl_net_buffer_ticks\` | 0, 1, 2 | The buffering setting |

These can go in an [autoexec](/guides/how-to-create-a-cs2-autoexec) if you want the same display on every PC. Full descriptions are in the [console command reference](/commands).

Commands from older guides that are not in the current build: \`net_graph\`, \`net_graphpos\`, \`net_graphproportionalfont\` and \`cq_netgraph\`. \`cl_showpos\` still exists but is cheat-protected, so it only works on a server with cheats enabled, such as your own practice match.

## Using the display to tune settings

1. Note the average FPS and the slowest frame time in a repeatable spot.
2. Change one video setting and compare. The method is described in [best CS2 settings for FPS](/guides/best-cs2-settings-for-fps).
3. Choose a frame cap that your system holds even in busy fights, so the slowest frame time stays close to the average.
4. Once you are happy, switch the options to **If conditions are poor** and forget about them until they appear.
`,
  faq: [
    { q: "What replaced net_graph in CS2?", a: "The Telemetry section under Settings > Game. Valve added it on 15 February 2024. net_graph is not in the current build, and the interim cq_netgraph command was deleted in the same update." },
    { q: "What do the two numbers next to FPS mean?", a: "According to Steam Support, the left number is the maximum, meaning the slowest, recent frame time in milliseconds and the right number is the average frames per second. A big gap between what the average implies and the slowest frame is what stutter looks like." },
    { q: "What is a good tick miss rate in CS2?", a: "Steam Support suggests a warning threshold between 0.1% and 0.5%. Occasional misses below that are normal on most connections. Sustained higher values mean loss or jitter is affecting what you see." },
    { q: "Does turning on the telemetry display cost FPS?", a: "We have no measurement showing a meaningful cost, and Valve documents none. If you are concerned, use the If conditions are poor value so that the display only appears when something is wrong." },
  ],
  sources: [
    { label: "Steam Support: Source2 Telemetry HUD", url: "https://help.steampowered.com/en/faqs/view/5E6F-5B36-5485-F6B9" },
    { label: "CS2 release notes, 15 February 2024: Telemetry settings added, cq_netgraph deleted", url: "https://store.steampowered.com/news/app/730/view/6856237235656946987" },
    { label: "CS2 release notes, 2 October 2024: network jitter and misdelivery graph", url: "https://store.steampowered.com/news/app/730/view/4674264042199559950" },
    { label: "CS2 release notes, 12 November 2024: missed ticks and detailed network display", url: "https://store.steampowered.com/news/app/730/view/4472731215261073715" },
    { label: "CS2 game settings menu layout, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/panorama/layout/settings/settings_game.xml" },
    { label: "CS2 console variable dump, live build (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt" },
  ],
  relatedTools: ["cs2-frame-time-calculator", "cs2-fps-optimizer", "cs2-console-commands", "cs2-autoexec-generator"],
  relatedGuides: ["best-cs2-settings-for-fps", "cs2-sub-tick-explained", "nvidia-reflex-and-amd-anti-lag-in-cs2"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
